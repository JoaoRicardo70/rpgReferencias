import { describe, it, expect, vi } from 'vitest';
import { testarConexaoVoz } from './testeConexaoVoz';
import { diagnosticoDeConexao } from '../core/iceServers';

function rtcFalso(candidatos, { lancar = false } = {}) {
    return class {
        constructor(config) { this.config = config; this.fechada = false; rtcFalso.ultima = this; }
        createDataChannel() {}
        async createOffer() { if (lancar) throw new Error('x'); return {}; }
        async setLocalDescription() { setTimeout(() => { candidatos.forEach(c => this.onicecandidate({ candidate: c })); this.onicecandidate({ candidate: null }); }, 0); }
        close() { this.fechada = true; }
    };
}

describe('🩺 teste de conexão da chamada', () => {
    it('junta os tipos de caminho encontrados, usa a reserva do PeerJS e fecha a conexão', async () => {
        const RTC = rtcFalso([{ candidate: 'candidate:1 1 udp 1 10.0.0.2 5000 typ host' }, { type: 'srflx', candidate: '' }, { candidate: 'candidate:3 1 udp 1 1.2.3.4 5000 typ relay raddr x' }]);
        const tipos = await testarConexaoVoz({ env: {}, RTC, tempoMs: 1000 });
        expect(tipos.sort()).toEqual(['host', 'relay', 'srflx']);
        expect(JSON.stringify(rtcFalso.ultima.config.iceServers)).toContain('turn.peerjs.com');
        expect(rtcFalso.ultima.fechada).toBe(true);
    });
    it('sem WebRTC ou com erro devolve lista vazia, sem quebrar', async () => {
        expect(await testarConexaoVoz({ RTC: null })).toEqual([]);
        expect(await testarConexaoVoz({ env: {}, RTC: rtcFalso([], { lancar: true }), tempoMs: 50 })).toEqual([]);
    });
    it('desiste no tempo limite se a rede não responde', async () => {
        vi.useFakeTimers();
        const RTC = class { createDataChannel() {} async createOffer() { return {}; } async setLocalDescription() {} close() {} };
        const p = testarConexaoVoz({ env: {}, RTC, tempoMs: 5000 });
        await vi.advanceTimersByTimeAsync(5000);
        expect(await p).toEqual([]);
        vi.useRealTimers();
    });
    it('diagnóstico em português para cada caso', () => {
        expect(diagnosticoDeConexao(['host', 'srflx', 'relay']).nivel).toBe('ok');
        expect(diagnosticoDeConexao(['host', 'srflx']).nivel).toBe('alerta');
        expect(diagnosticoDeConexao(['host']).nivel).toBe('erro');
        expect(diagnosticoDeConexao([]).texto).toContain('bloqueou');
    });
});
