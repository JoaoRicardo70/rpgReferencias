import { describe, it, expect } from 'vitest';
import { montarIceServers, temTurnConfigurado } from '../core/iceServers';

describe('montarIceServers', () => {
    it('sem variáveis de ambiente: STUN + a retransmissão de reserva do PeerJS (nunca as credenciais openrelayproject revogadas)', () => {
        const servidores = montarIceServers({});
        const stun = servidores.filter(s => String(s.urls).startsWith('stun:'));
        expect(stun.length).toBeGreaterThan(0);
        expect(servidores.at(-1)).toEqual({ urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' });
        expect(JSON.stringify(servidores)).not.toMatch(/openrelay/);
        expect(temTurnConfigurado({})).toBe(false);
    });

    it('acrescenta o TURN configurado com usuário e credencial', () => {
        const env = {
            VITE_TURN_URLS: 'turn:a.example:80, turn:a.example:443?transport=tcp',
            VITE_TURN_USERNAME: 'u',
            VITE_TURN_CREDENTIAL: 'p',
        };
        const lista = montarIceServers(env);
        const turn = lista.at(-1);
        expect(turn).toEqual({ urls: ['turn:a.example:80', 'turn:a.example:443?transport=tcp'], username: 'u', credential: 'p' });
        expect(JSON.stringify(lista)).not.toMatch(/peerjs\.com/);
        expect(temTurnConfigurado(env)).toBe(true);
    });

    it('ignora TURN incompleto (sem usuário ou credencial)', () => {
        expect(temTurnConfigurado({ VITE_TURN_URLS: 'turn:a.example:80' })).toBe(false);
        expect(temTurnConfigurado({ VITE_TURN_URLS: 'turn:a.example:80', VITE_TURN_USERNAME: 'u' })).toBe(false);
        expect(temTurnConfigurado({ VITE_TURN_URLS: ' , ', VITE_TURN_USERNAME: 'u', VITE_TURN_CREDENTIAL: 'p' })).toBe(false);
    });
});
