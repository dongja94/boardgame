import { useCallback, useEffect, useRef, useState } from 'react';
import { emitAck } from './api.js';

const ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];

/**
 * 방 안 음성 통화 (WebRTC 메시). 시그널링은 socket.io 로 서버를 거친다.
 * 새로 들어온 사람이 기존 참가자들에게 offer 를 보낸다.
 */
export function useVoice(socket) {
  const [joined, setJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [streams, setStreams] = useState({}); // socketId -> MediaStream
  const [speaking, setSpeaking] = useState({}); // socketId | 'me' -> bool
  const localRef = useRef(null);
  const pcs = useRef(new Map());
  const pendingIce = useRef(new Map());
  const analysers = useRef(new Map());
  const audioCtx = useRef(null);

  const watchLevel = useCallback((key, stream) => {
    try {
      if (!audioCtx.current) audioCtx.current = new (window.AudioContext || window.webkitAudioContext)();
      const src = audioCtx.current.createMediaStreamSource(stream);
      const an = audioCtx.current.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      analysers.current.set(key, an);
    } catch {
      /* 음량 표시는 선택 기능 */
    }
  }, []);

  useEffect(() => {
    if (!joined) return;
    const buf = new Uint8Array(256);
    const t = setInterval(() => {
      const next = {};
      for (const [key, an] of analysers.current) {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += (v - 128) * (v - 128);
        next[key] = Math.sqrt(sum / buf.length) > 6;
      }
      setSpeaking((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }, 200);
    return () => clearInterval(t);
  }, [joined]);

  const closePeer = useCallback((id) => {
    pcs.current.get(id)?.close();
    pcs.current.delete(id);
    pendingIce.current.delete(id);
    analysers.current.delete(id);
    setStreams((s) => {
      const { [id]: _, ...rest } = s;
      return rest;
    });
  }, []);

  const createPeer = useCallback(
    (peerId) => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      localRef.current?.getTracks().forEach((t) => pc.addTrack(t, localRef.current));
      pc.onicecandidate = (e) => {
        if (e.candidate) socket.emit('voice:signal', { to: peerId, data: { candidate: e.candidate } });
      };
      pc.ontrack = (e) => {
        const stream = e.streams[0];
        setStreams((s) => ({ ...s, [peerId]: stream }));
        watchLevel(peerId, stream);
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') closePeer(peerId);
      };
      pcs.current.set(peerId, pc);
      return pc;
    },
    [socket, closePeer, watchLevel]
  );

  useEffect(() => {
    if (!socket) return;
    const onSignal = async ({ from, data }) => {
      if (!localRef.current) return;
      let pc = pcs.current.get(from);
      try {
        if (data.sdp) {
          if (!pc) pc = createPeer(from);
          await pc.setRemoteDescription(data.sdp);
          if (data.sdp.type === 'offer') {
            await pc.setLocalDescription(await pc.createAnswer());
            socket.emit('voice:signal', { to: from, data: { sdp: pc.localDescription } });
          }
          for (const c of pendingIce.current.get(from) || []) await pc.addIceCandidate(c);
          pendingIce.current.delete(from);
        } else if (data.candidate) {
          if (pc?.remoteDescription) await pc.addIceCandidate(data.candidate);
          else pendingIce.current.set(from, [...(pendingIce.current.get(from) || []), data.candidate]);
        }
      } catch (e) {
        console.warn('voice signal error', e);
      }
    };
    const onLeft = ({ socketId }) => closePeer(socketId);
    socket.on('voice:signal', onSignal);
    socket.on('voice:left', onLeft);
    return () => {
      socket.off('voice:signal', onSignal);
      socket.off('voice:left', onLeft);
    };
  }, [socket, createPeer, closePeer]);

  const leave = useCallback(() => {
    for (const id of [...pcs.current.keys()]) closePeer(id);
    localRef.current?.getTracks().forEach((t) => t.stop());
    localRef.current = null;
    analysers.current.clear();
    setJoined(false);
    setSpeaking({});
    if (socket?.connected) socket.emit('voice:leave');
  }, [socket, closePeer]);

  const join = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('이 환경에서는 마이크를 사용할 수 없습니다 (HTTPS 또는 localhost 필요)');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    localRef.current = stream;
    watchLevel('me', stream);
    setMuted(false);
    try {
      const r = await emitAck(socket, 'voice:join');
      setJoined(true);
      for (const p of r.peers) {
        const pc = createPeer(p.socketId);
        await pc.setLocalDescription(await pc.createOffer());
        socket.emit('voice:signal', { to: p.socketId, data: { sdp: pc.localDescription } });
      }
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop());
      localRef.current = null;
      throw e;
    }
  }, [socket, createPeer, watchLevel]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    localRef.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
    socket?.emit('voice:mute', { muted: next });
  }, [muted, socket]);

  // 소켓이 바뀌거나(재로그인) 화면을 떠나면 통화 종료
  useEffect(() => () => leave(), [leave]);
  useEffect(() => {
    if (!socket) return;
    const onDisc = () => {
      if (localRef.current) leave();
    };
    socket.on('disconnect', onDisc);
    return () => socket.off('disconnect', onDisc);
  }, [socket, leave]);

  return { joined, muted, streams, speaking, join, leave, toggleMute };
}
