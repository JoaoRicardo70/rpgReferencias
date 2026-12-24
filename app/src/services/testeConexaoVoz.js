// ==========================================
// 🩺 Teste de conexão da chamada: abre uma conexão WebRTC só para ver quais caminhos de rede este aparelho consegue
// (rede local, conexão direta, retransmissão). Não liga para ninguém e não usa o microfone. Leitura em core/iceServers.js.
// ==========================================
import { montarIceServers } from '../core/iceServers';

export const TEMPO_TESTE_CONEXAO_MS = 8000;

// Devolve a lista de tipos encontrados (ex.: ['host', 'srflx', 'relay']). Nunca lança.
export async function testarConexaoVoz({ env = import.meta.env, tempoMs = TEMPO_TESTE_CONEXAO_MS, RTC = (typeof RTCPeerConnection !== 'undefined' ? RTCPeerConnection : null) } = {}) {
    if (!RTC) return [];
    let pc = null;
    try {
        pc = new RTC({ iceServers: montarIceServers(env) });
        const tipos = new Set();
        const pronto = new Promise((resolver) => {
            const fim = setTimeout(resolver, tempoMs);
            pc.onicecandidate = (e) => {
                if (!e.candidate) { clearTimeout(fim); resolver(); return; }
                const m = / typ ([a-z]+)/.exec(e.candidate.candidate || '');
                const tipo = e.candidate.type || (m && m[1]);
                if (tipo) tipos.add(tipo);
                if (tipo === 'relay') { clearTimeout(fim); resolver(); }
            };
        });
        pc.createDataChannel('teste');
        await pc.setLocalDescription(await pc.createOffer());
        await pronto;
        return [...tipos];
    } catch (e) {
        return [];
    } finally {
        try { if (pc) pc.close(); } catch (e) { /* já fechada */ }
    }
}
