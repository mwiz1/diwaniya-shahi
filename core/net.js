/* الاتصال المشترك: جهاز صاحب الغرفة هو السيرفر، والباقين يتصلون فيه مباشرة (PeerJS / WebRTC). */
(function (root) {
  'use strict';

  let PREFIX = 'diwaniya-shahi-party-v1-';
  const PEER_OPTS = {
    debug: 1,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
      ],
    },
  };
  const HEARTBEAT_MS = 4000;
  const STALE_MS = 14000;

  const makeCode = () => String(Math.floor(1000 + Math.random() * 9000));

  class HostNet {
    constructor(opts) {
      this.code = opts.code;
      this.resume = !!opts.resume;
      this.h = opts;
      this.conns = new Set();
      this.lastSeen = new Map();
      this.tries = 0;
      this.dead = false;
    }

    start() {
      if (this.dead) return;
      const peer = new Peer(PREFIX + this.code, PEER_OPTS);
      this.peer = peer;
      peer.on('open', () => { this.tries = 0; this.h.onReady(this.code); });
      peer.on('connection', (conn) => this.accept(conn));
      peer.on('disconnected', () => {
        if (!this.dead && !peer.destroyed) setTimeout(() => peer.reconnect(), 1500);
      });
      peer.on('error', (e) => {
        if (e.type === 'unavailable-id') {
          peer.destroy();
          if (this.resume && this.tries < 8) {
            this.tries++;
            setTimeout(() => this.start(), 1500 * this.tries);
          } else if (!this.resume) {
            this.code = makeCode();
            this.start();
          } else {
            this.h.onError('id');
          }
        } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
          this.h.onError('network');
        } else {
          console.warn('peer error', e.type, e);
        }
      });
      if (!this.sweeper) {
        this.sweeper = setInterval(() => {
          const now = Date.now();
          for (const c of this.conns) {
            if (now - (this.lastSeen.get(c) || 0) > STALE_MS) this.drop(c);
          }
        }, HEARTBEAT_MS);
      }
    }

    accept(conn) {
      conn.on('open', () => {
        this.conns.add(conn);
        this.lastSeen.set(conn, Date.now());
      });
      conn.on('data', (d) => {
        this.lastSeen.set(conn, Date.now());
        if (d && d.t === 'ping') return this.send(conn, { t: 'pong' });
        this.h.onMessage(conn, d);
      });
      conn.on('close', () => this.drop(conn));
      conn.on('error', () => this.drop(conn));
    }

    drop(conn) {
      if (!this.conns.has(conn)) return;
      this.conns.delete(conn);
      this.lastSeen.delete(conn);
      try { conn.close(); } catch (_) {}
      this.h.onLeave(conn);
    }

    send(conn, msg) {
      if (conn && conn.open) {
        try { conn.send(msg); } catch (e) { console.warn(e); }
      }
    }

    destroy() {
      this.dead = true;
      clearInterval(this.sweeper);
      if (this.peer) this.peer.destroy();
    }
  }

  class ClientNet {
    constructor(opts) {
      this.code = opts.code;
      this.h = opts;
      this.dead = false;
      this.everOpened = false;
    }

    start() {
      if (this.dead) return;
      const peer = new Peer(PEER_OPTS);
      this.peer = peer;
      peer.on('open', () => this.connect());
      peer.on('disconnected', () => {
        if (!this.dead && !peer.destroyed) setTimeout(() => peer.reconnect(), 1500);
      });
      peer.on('error', (e) => {
        if (e.type === 'peer-unavailable') {
          if (this.everOpened) this.retry();
          else this.h.onError('notfound');
        } else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
          this.retry();
        } else {
          console.warn('peer error', e.type, e);
        }
      });
    }

    connect() {
      if (this.dead) return;
      const conn = this.peer.connect(PREFIX + this.code, { reliable: true });
      this.conn = conn;
      let opened = false;
      const openTimer = setTimeout(() => { if (!opened) this.retry(); }, 12000);
      conn.on('open', () => {
        opened = true;
        clearTimeout(openTimer);
        this.everOpened = true;
        this.lastSeen = Date.now();
        this.h.onOpen();
        clearInterval(this.beat);
        this.beat = setInterval(() => {
          this.send({ t: 'ping' });
          if (Date.now() - this.lastSeen > STALE_MS) this.retry();
        }, HEARTBEAT_MS);
      });
      conn.on('data', (d) => {
        this.lastSeen = Date.now();
        if (d && d.t === 'pong') return;
        this.h.onMessage(d);
      });
      conn.on('close', () => { if (opened) this.retry(); });
      conn.on('error', () => this.retry());
    }

    retry() {
      if (this.dead || this.retrying) return;
      this.retrying = true;
      clearInterval(this.beat);
      try { this.conn && this.conn.close(); } catch (_) {}
      this.h.onClose();
      setTimeout(() => {
        this.retrying = false;
        if (this.dead) return;
        if (!this.peer || this.peer.destroyed) this.start();
        else if (this.peer.disconnected) { this.peer.reconnect(); setTimeout(() => this.connect(), 1500); }
        else this.connect();
      }, 2000);
    }

    send(msg) {
      if (this.conn && this.conn.open) {
        try { this.conn.send(msg); } catch (e) { console.warn(e); }
      }
    }

    destroy() {
      this.dead = true;
      clearInterval(this.beat);
      if (this.peer) this.peer.destroy();
    }
  }

  root.PartyNet = { HostNet, ClientNet, makeCode, setGame(id) { PREFIX = 'diwaniya-shahi-' + id + '-v1-'; } };
})(window);
