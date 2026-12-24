// Servidores ICE do rádio de voz (WebRTC via PeerJS).
//
// STUN só descobre o endereço público; quando os dois jogadores estão atrás de NATs que não
// aceitam conexão direta (roteadores simétricos, CGNAT, redes de faculdade/empresa) o áudio só
// passa por um servidor TURN de retransmissão. Os TURN públicos "openrelayproject" que o
// projeto usava foram revogados (respondem "400 allocate error"), então o TURN agora vem de
// variáveis de build — VITE_TURN_URLS (separadas por vírgula), VITE_TURN_USERNAME e
// VITE_TURN_CREDENTIAL — para não deixar credenciais mortas no código.

const STUN_PADRAO = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:global.stun.twilio.com:3478' },
];

// Retransmissão pública do próprio PeerJS (a mesma empresa do servidor que já conecta a chamada: 0.peerjs.com). É o que a
// biblioteca usa de fábrica; o app trocava a configuração dela por uma só com STUN e perdia essa reserva, e quem estava atrás
// de CGNAT (4G/5G, várias operadoras de fibra) não conseguia entrar ou ninguém o ouvia. Vale quando não há TURN próprio.
// Só UDP na porta 3478: uma rede que bloqueia UDP ainda precisa de um TURN próprio com TCP/TLS (variáveis abaixo).
export const TURN_RESERVA_PEERJS = {
    urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
    username: 'peerjs',
    credential: 'peerjsp',
};

export function montarIceServers(env = {}) {
    const servidores = [...STUN_PADRAO];
    const urls = String(env.VITE_TURN_URLS || '')
        .split(',')
        .map(u => u.trim())
        .filter(Boolean);

    if (urls.length > 0 && env.VITE_TURN_USERNAME && env.VITE_TURN_CREDENTIAL) {
        servidores.push({
            urls,
            username: env.VITE_TURN_USERNAME,
            credential: env.VITE_TURN_CREDENTIAL,
        });
    } else {
        servidores.push({ ...TURN_RESERVA_PEERJS, urls: [...TURN_RESERVA_PEERJS.urls] });
    }
    return servidores;
}

// Há um TURN PRÓPRIO configurado (variáveis de build)? A reserva do PeerJS não conta.
export function temTurnConfigurado(env = {}) {
    const urls = String(env.VITE_TURN_URLS || '').split(',').map(u => u.trim()).filter(Boolean);
    return urls.length > 0 && !!env.VITE_TURN_USERNAME && !!env.VITE_TURN_CREDENTIAL;
}

// Lê o resultado de um teste de conexão (services/testeConexaoVoz.js): os tipos de caminho que o aparelho conseguiu.
// host = rede local; srflx = endereço público (conexão direta); relay = retransmissão (passa por qualquer NAT).
export function diagnosticoDeConexao(tipos = []) {
    const t = new Set(tipos);
    if (t.has('relay')) return { nivel: 'ok', texto: '✅ Conexão boa: este aparelho consegue falar com qualquer um, até quem está no 4G/5G.' };
    if (t.has('srflx')) return { nivel: 'alerta', texto: '⚠️ Só conexão direta: com quem estiver em 4G/5G ou numa rede mais fechada pode não conectar. A rede está bloqueando a retransmissão (UDP).' };
    if (t.has('host')) return { nivel: 'erro', texto: '❌ Só a rede local: este aparelho não consegue sair para a internet pela chamada. Tente outra rede (Wi-Fi ⇄ 4G) ou um navegador sem bloqueio.' };
    return { nivel: 'erro', texto: '❌ Nenhum caminho de rede: o navegador bloqueou a chamada (permissões, VPN ou extensão de privacidade).' };
}
