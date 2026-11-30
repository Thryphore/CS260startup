const LiveEvent = {
  System: 'system',
  Skip: 'skip',
  Vote: 'vote',
};

class EventMessage {
  constructor(from, type, value) {
    this.from = from;
    this.type = type;
    this.value = value;
  }
}

class LiveEventNotifier {
  handlers = [];

  constructor() {
    const protocol = window.location.protocol === 'http:' ? 'ws' : 'wss';
    this.socket = new WebSocket(`${protocol}://${window.location.host}/ws`);

    this.socket.onopen = () => {
      this.receiveEvent(new EventMessage('system', LiveEvent.System, { msg: 'connected' }));
    };

    this.socket.onclose = () => {
      this.receiveEvent(new EventMessage('system', LiveEvent.System, { msg: 'disconnected' }));
    };

    this.socket.onmessage = async (msg) => {
      try {
        const event = JSON.parse(await msg.data.text());
        this.receiveEvent(event);
      } catch {
        // Ignore malformed peer payloads
      }
    };
  }

  broadcastEvent(from, type, value) {
    const event = new EventMessage(from, type, value);
    // Show the event locally; peerProxy forwards it to everyone else.
    this.receiveEvent(event);
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(event));
    }
  }

  addHandler(handler) {
    this.handlers.push(handler);
    if (this.socket.readyState === WebSocket.OPEN) {
      handler(new EventMessage('system', LiveEvent.System, { msg: 'connected' }));
    }
  }

  removeHandler(handler) {
    this.handlers = this.handlers.filter((h) => h !== handler);
  }

  receiveEvent(event) {
    this.handlers.forEach((handler) => {
      handler(event);
    });
  }
}

const LiveNotifier = new LiveEventNotifier();
export { LiveEvent, LiveNotifier };
