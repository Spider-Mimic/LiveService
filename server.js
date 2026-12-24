const { join } = require('node:path');

try {
    process.loadEnvFile(join(__dirname, '.env'));
} catch (error) {
    if (error.code !== 'ENOENT') throw error;
}

const express = require('express');
const { Server } = require('socket.io');
const app = express();

app.use(express.static('public'));

const server = app.listen(7050,() =>{
    console.log("서버 실행 중");
    console.log(`http://localhost:${server.address().port}/main.html`);
});
const socket = new Server(server);

const random_match = require("./src/random_match");
const create_room = require("./src/create_room");

socket.on('connection', (client_socket) => {
    random_match(socket,client_socket);
    create_room(client_socket);
})


