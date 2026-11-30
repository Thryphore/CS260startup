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
  socket = null;

  connect() {
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'http:' ? 'ws' : 'wss';
    this.socket = new WebSocket(`${protocol}://${window.location.host}/ws`);

    this.socket.onopen = () => {
      this.receiveEvent(new EventMessage('system', LiveEvent.System, { msg: 'connected' }));
    };

    this.socket.onclose = () => {
      this.socket = null;
      this.receiveEvent(new EventMessage('system', LiveEvent.System, { msg: 'disconnected' }));
    };

    this.socket.onmessage = async (msg) => {
      try {
        const raw =
          typeof msg.data === 'string'
            ? msg.data
            : msg.data instanceof Blob
              ? await msg.data.text()
              : String(msg.data);
        const event = JSON.parse(raw);
        this.receiveEvent(event);
      } catch (err) {
        console.warn('Ignoring malformed WebSocket payload', err);
      }
    };
  }

  disconnect() {
    if (!this.socket) {
      this.receiveEvent(new EventMessage('system', LiveEvent.System, { msg: 'disconnected' }));
      return;
    }

    const socket = this.socket;
    this.socket = null;
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.close();
    this.receiveEvent(new EventMessage('system', LiveEvent.System, { msg: 'disconnected' }));
  }

  broadcastEvent(from, type, value) {
    const event = new EventMessage(from, type, value);
    // Show the event locally; peerProxy forwards it to everyone else.
    this.receiveEvent(event);
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(event));
    }
  }

  addHandler(handler) {
    this.handlers.push(handler);
    if (this.socket?.readyState === WebSocket.OPEN) {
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
