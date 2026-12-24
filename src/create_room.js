const { randomInt } = require('node:crypto');
const { Pool } = require('pg');

const db = new Pool();
const capacities = new Map([['1v1', 2], ['4', 4], ['8', 8]]);

function close_room(room_id) {
    return db.query(
        "UPDATE public.rooms SET status = 'closed' WHERE id = $1",
        [room_id]
    );
}

function create_room(client_socket) {
    let creating = false;

    client_socket.on('create_room', async (data) => {
        const { room_name, room_type } = data || {};
        const capacity = capacities.get(room_type);

        if (typeof room_name !== 'string' || !room_name.trim()) {
            client_socket.emit('room_error', '방 이름을 입력해 주세요.');
            return;
        }

        if (!capacity) {
            client_socket.emit('room_error', '경기 방식을 선택해 주세요.');
            return;
        }

        if (client_socket.data.created_room) {
            client_socket.emit('room_created', {
                room_code: client_socket.data.created_room.join_code
            });
            return;
        }

        if (creating) return;
        creating = true;

        try {
            let attempts = 0;

            while (attempts < 10) {
                attempts++;
                const room_code = String(randomInt(100000, 1000000));

                const result = await db.query(`
                    INSERT INTO public.rooms (host_user_id, room_name, join_code, capacity)
                    VALUES ($1, $2, $3, $4)
                    ON CONFLICT (join_code) WHERE status IN ('waiting', 'playing')
                    DO NOTHING
                    RETURNING id, join_code
                `, [1, room_name.trim(), room_code, capacity]);

                const room = result.rows[0];
                if (!room) continue; // 중복이면 새 번호 뽑기

                if (!client_socket.connected) {
                    await close_room(room.id);
                    return;
                }

                client_socket.data.created_room = room;
                client_socket.emit('room_created', { room_code: room.join_code });
                return;
            }

            client_socket.emit('room_error', '코드 발급에 실패했어요. 다시 시도해 주세요.');
        } catch (error) {
            console.error('방 저장 오류', error.message);
            client_socket.emit('room_error', 'DB에 방을 저장하지 못했어요.');
        } finally {
            creating = false;
        }
    });

    client_socket.on('disconnect', async () => {
        const room = client_socket.data.created_room;
        if (!room) return;

        try {
            await close_room(room.id);
        } catch (error) {
            console.error('방 종료 오류', error.message);
        }
    });
}

module.exports = create_room;