/**
 * A small Socket.IO client on Node's own WebSocket, so that the tests need no extra package.
 * Messages start with a number: 0 opened, 2 ping, 3 pong, 40 connected, 42 event, 44 refused.
 */
const connectSocket = (url, token) => new Promise((resolve, reject) => {
  const ws = new WebSocket(`${url.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket`);
  const events = [];
  const client = {
    events,
    find: (name) => events.find((event) => event.name === name)?.data,
    emit: (name, data) => ws.send(`42${JSON.stringify([name, data])}`),
    close: () => ws.close()
  };
  ws.onerror = () => reject(new Error('The socket did not connect'));
  ws.onmessage = ({ data: message }) => {
    if (message.startsWith('0')) ws.send(`40${JSON.stringify({ token })}`);
    else if (message === '2') ws.send('3');
    else if (message.startsWith('40')) resolve(client);
    else if (message.startsWith('44')) {
      ws.close();
      reject(new Error(JSON.parse(message.slice(2)).message));
    } else if (message.startsWith('42')) {
      const [name, data] = JSON.parse(message.slice(2));
      events.push({ name, data });
    }
  };
});

module.exports = { connectSocket };
