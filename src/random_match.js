const q = []; 
const { match } = require("node:assert");
const {randomUUID} = require("node:crypto");
const matches = new Set();
const board_size = 10;
const ship_sizes = new Map([
    ['carrier', 5], ['battleship', 4], ['cruiser', 3],
    ['submarine', 3], ['destroyer', 2]
]);

function is_board_cell(row, col) {
    return Number.isInteger(row) && row >= 0 && row < board_size &&
        Number.isInteger(col) && col >= 0 && col < board_size;
}

function read_fleet(placements) {
    if (!Array.isArray(placements) || placements.length !== ship_sizes.size) return null;

    const fleet = [];
    const used_ids = new Set();
    const occupied = new Set();

    for (const placement of placements) {
        if (!placement || typeof placement !== 'object') return null;
        const { id, row, col, orientation } = placement;
        const size = ship_sizes.get(id);
        if (!size || used_ids.has(id) || !is_board_cell(row, col)) return null;
        if (orientation !== 'horizontal' && orientation !== 'vertical') return null;

        const cells = [];
        for (let offset = 0; offset < size; offset++) {
            const r = row + (orientation === 'vertical' ? offset : 0);
            const c = col + (orientation === 'horizontal' ? offset : 0);
            const key = r * board_size + c;
            if (!is_board_cell(r, c) || occupied.has(key)) return null;
            occupied.add(key);
            cells.push(key);
        }

        used_ids.add(id);
        fleet.push({ id, row, col, orientation, cells, remaining: size });
    }

    return fleet;
}

function random_match(socket, client_socket){
    client_socket.on('random_match',()=>{
        if(q.includes(client_socket.id)){
            return;
        }
        q.push(client_socket.id);
        console.log(`매칭 요청으로 인한 현재 대기 인원 수 : ` + q.length);
        if(q.length>=2){
            const p1 = q.shift();
            const p2 = q.shift();
            const match_id = crypto.randomUUID();
            matches.add(match_id);
            console.log(p1 + " , " + p2 + " 매칭 성공");

            socket.to(p1).emit("match_found",match_id);
            socket.to(p2).emit("match_found",match_id);
        }
    });

    client_socket.on("join_game",(match_id)=>{
        if (client_socket.data.match_id) return;
        
        if(matches.has(match_id) === false){
            return;
        }
        const rooms = socket.of('/').adapter.rooms; 
        const room = rooms.get(match_id);

        if(room && room.size>=2){
            return;
        }
        client_socket.join(match_id);
        client_socket.data.match_id = match_id;
        if(rooms.get(match_id).size === 2){
            socket.to(match_id).emit('game_ready');
        }
    })
    client_socket.on('place_ready', (match_id, placements, done) => {
        if (typeof done !== 'function') return;
        const rooms = socket.of('/');
        const room = rooms.adapter.rooms.get(match_id);

        if (!room || room.size !== 2 || !room.has(client_socket.id)) {
            done('상대방이 아직 경기방에 없습니다.');
            return;
        }
        if (client_socket.data.ready) {
            done(null);
            return;
        }
        const fleet = read_fleet(placements);
        if (!fleet) {
            done('함선 배치를 확인해 주세요.');
            return;
        }
        client_socket.data.fleet = fleet;
        client_socket.data.incoming_shots = [];
        client_socket.data.ready = true;
        done(null);
        let count = 0;
        for (const id of room){
            const p = rooms.sockets.get(id);
            if(p && p.data.ready){
                count++;
            }
        }
        socket.to(match_id).emit("count", count);
    })
    client_socket.on('start_game', (match_id) => {
        const namespace = socket.of('/');
        const room = namespace.adapter.rooms.get(match_id);
        if (!room || room.size !== 2 || !room.has(client_socket.id)) {
            client_socket.emit('start_not_ready');
            return;
        }

        const players = [...room].map(id => namespace.sockets.get(id));
        if (players.some(player => !player || !player.data.ready)) {
            client_socket.emit('start_not_ready');
            return;
        }
        if (players.some(player => player.data.started)) return;

        const first_player_id = players[0].id;
        for (const player of players) {
            player.data.started = true;
            player.data.has_turn = player.id === first_player_id;
        }
        socket.to(match_id).emit('battle_start', first_player_id);
    });
    client_socket.on('fire_shot', (match_id, shot, done) => {
        if (typeof done !== 'function') return;

        const namespace = socket.of('/');
        const room = namespace.adapter.rooms.get(match_id);
        if (!room || room.size !== 2 || !room.has(client_socket.id) ||
            !client_socket.data.started || !client_socket.data.has_turn) {
            done('지금은 공격할 수 없습니다.');
            return;
        }

        if (!shot || !is_board_cell(shot.row, shot.col)) {
            done('공격 좌표가 잘못됐습니다.');
            return;
        }
        const { row, col } = shot;
        const other_id = [...room].find(id => id !== client_socket.id);
        const opponent = namespace.sockets.get(other_id);
        if (!opponent || !opponent.data.started) {
            done('상대방의 연결을 확인해 주세요.');
            return;
        }

        const key = row * board_size + col;
        const shots = opponent.data.incoming_shots;
        if (shots.includes(key)) {
            done('이미 공격한 칸입니다.');
            return;
        }

        shots.push(key);
        const ship = opponent.data.fleet.find(item => item.cells.includes(key));
        if (ship) ship.remaining--;

        const sunk = ship && ship.remaining === 0;
        const defeated = opponent.data.fleet.every(item => item.remaining === 0);
        const result = {
            shooter_id: client_socket.id,
            row,
            col,
            outcome: sunk ? 'sunk' : ship ? 'hit' : 'miss',
            sunk_ship: sunk ? { id: ship.id, row: ship.row, col: ship.col, orientation: ship.orientation } : null,
            next_player_id: defeated ? null : opponent.id,
            winner_id: defeated ? client_socket.id : null
        };

        client_socket.data.has_turn = false;
        opponent.data.has_turn = !defeated;
        socket.to(match_id).emit('shot_result', result);
        done(null);
    });

    client_socket.on('disconnecting', () => {
        const match_id = client_socket.data.match_id;
        if (!match_id) return;
        matches.delete(match_id);
        client_socket.to(match_id).emit('opponent_left');
    });

    client_socket.on('disconnect',() => {
        const index = q.indexOf(client_socket.id);
        if(index === -1){
            return;
        }
        q.splice(index,1);
        console.log("연결 끊기로 인한 현재 대기 인원 수 : " + q.length);
    })
}

module.exports = random_match;