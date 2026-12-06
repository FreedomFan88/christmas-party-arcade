/**
 * p2p-controller.js — Lightweight WebRTC P2P Phone-to-Screen Controller
 * Uses PeerJS (free public signaling + free Google STUN servers, no paid backend).
 *
 * Include PeerJS before this script:
 *   <script src="https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js"></script>
 *   <script src="p2p-controller.js"></script>
 */
(function (global) {
  'use strict';

  const STUN_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' }
    ]
  };

  const ROOM_PREFIX = 'game-room-';

  function makeRoomCode(len = 4) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < len; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  /**
   * Host (Main Game Screen)
   * Usage:
   *   const host = P2PController.createHost({
   *     onReady: (roomCode) => console.log('Room:', roomCode),
   *     onPlayerJoin: (playerId, meta) => {},
   *     onInput: (playerId, data) => {},
   *     onPlayerLeave: (playerId) => {},
   *     onError: (err) => {}
   *   });
   */
  function createHost(callbacks = {}) {
    if (!global.Peer) {
      throw new Error('PeerJS is required. Load peerjs.min.js before p2p-controller.js.');
    }

    const roomCode = (callbacks.roomCode || makeRoomCode(4)).toUpperCase();
    const peerId = ROOM_PREFIX + roomCode;
    const players = new Map(); // playerId -> DataConnection

    const peer = new global.Peer(peerId, {
      config: STUN_CONFIG,
      debug: 1
    });

    peer.on('open', () => {
      if (callbacks.onReady) callbacks.onReady(roomCode);
    });

    peer.on('connection', (conn) => {
      const playerId = conn.peer;

      conn.on('open', () => {
        players.set(playerId, conn);
        conn.send({ type: 'welcome', roomCode, playerId });
        if (callbacks.onPlayerJoin) callbacks.onPlayerJoin(playerId, conn.metadata || {});
      });

      conn.on('data', (msg) => {
        if (callbacks.onInput) callbacks.onInput(playerId, msg);
      });

      const handleLeave = () => {
        if (players.has(playerId)) {
          players.delete(playerId);
          if (callbacks.onPlayerLeave) callbacks.onPlayerLeave(playerId);
        }
      };

      conn.on('close', handleLeave);
      conn.on('error', handleLeave);
    });

    peer.on('error', (err) => {
      if (callbacks.onError) callbacks.onError(err);
    });

    return {
      roomCode,
      sendTo(playerId, payload) {
        const conn = players.get(playerId);
        if (conn && conn.open) conn.send(payload);
      },
      broadcast(payload) {
        for (const conn of players.values()) {
          if (conn.open) conn.send(payload);
        }
      },
      getPlayerIds() {
        return Array.from(players.keys());
      },
      destroy() {
        for (const conn of players.values()) conn.close();
        players.clear();
        peer.destroy();
      }
    };
  }

  /**
   * Phone Controller (Client)
   * Usage:
   *   const ctrl = P2PController.connectController('ABCD', { name: 'Alex' }, {
   *     onConnected: () => {},
   *     onMessage: (msg) => {},
   *     onDisconnected: () => {},
   *     onError: (err) => {}
   *   });
   *   ctrl.sendInput({ action: 'jump', pressed: true });
   */
  function connectController(roomCode, metadata = {}, callbacks = {}) {
    if (!global.Peer) {
      throw new Error('PeerJS is required. Load peerjs.min.js before p2p-controller.js.');
    }

    const cleanCode = String(roomCode || '').trim().toUpperCase();
    const targetPeerId = ROOM_PREFIX + cleanCode;
    const peer = new global.Peer({ config: STUN_CONFIG, debug: 1 });
    let conn = null;

    peer.on('open', () => {
      conn = peer.connect(targetPeerId, {
        reliable: true,
        metadata
      });

      conn.on('open', () => {
        if (callbacks.onConnected) callbacks.onConnected(cleanCode);
      });

      conn.on('data', (msg) => {
        if (callbacks.onMessage) callbacks.onMessage(msg);
      });

      conn.on('close', () => {
        if (callbacks.onDisconnected) callbacks.onDisconnected();
      });

      conn.on('error', (err) => {
        if (callbacks.onError) callbacks.onError(err);
      });
    });

    peer.on('error', (err) => {
      if (callbacks.onError) callbacks.onError(err);
    });

    return {
      sendInput(payload) {
        if (conn && conn.open) {
          conn.send(payload);
          return true;
        }
        return false;
      },
      disconnect() {
        if (conn) conn.close();
        peer.destroy();
      }
    };
  }

  global.P2PController = { createHost, connectController };
})(window);
