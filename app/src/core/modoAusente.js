// ==========================================
// 🚶 MODO AUSENTE — lógica pura. Foi ao banheiro, pegar água? Liga o modo ausente e a Sexta-Feira (ou a BB, para o Mestre que
// a escolheu) avisa no aparelho quando a sua vez chegar no combate ou quando alguém te atacar e você precisar escolher a defesa.
// Desligado, nada de aviso de turno. A escolha fica só neste aparelho.
// ==========================================
import { ehNpc } from './tipoPersonagem';

export const CHAVE_MODO_AUSENTE = 'rpgModoAusente';
// Se a vez continua sua depois disto, um segundo aviso ("ainda é a sua vez").
export const LEMBRETE_AUSENTE_MS = 90 * 1000;
// Tocar no aviso abre o app com este parâmetro: o modo ausente desliga e o Mapa (onde se passa o turno) abre.
export const URL_VOLTEI = '/?voltei=1';
export const VIBRACAO_AUSENTE = [200, 100, 200, 100, 400];
export const TAG_AVISO_VEZ = 'rpg-vez';

// Identidade de um turno para o aviso: o combate (quando começou), a cena, a rodada e quem joga. Fica de fora a posição na ordem,
// que muda quando o Mestre reordena a iniciativa no meio da rodada (o turno é o mesmo, então o aviso não se repete).
export function chaveDoTurno({ iniciadoEm = 0, cenaId = '', rodada = 0, nome = '' } = {}) {
    if (!nome) return '';
    return `${iniciadoEm || 0}|${cenaId || 'default'}|${rodada || 0}|${String(nome).trim().toLowerCase()}`;
}

export function lerModoAusente(armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    try { return !!armazenamento && armazenamento.getItem(CHAVE_MODO_AUSENTE) === '1'; } catch (e) { return false; }
}

export function gravarModoAusente(ligado, armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    try {
        if (!armazenamento) return;
        if (ligado) armazenamento.setItem(CHAVE_MODO_AUSENTE, '1');
        else armazenamento.removeItem(CHAVE_MODO_AUSENTE);
    } catch (e) { /* sem localStorage: vale só até recarregar */ }
}

const chave = (n) => String(n || '').trim().toLowerCase();
const mesmoNome = (a, b) => !!chave(a) && chave(a) === chave(b);

// De quem é a vez que me interessa? O meu personagem (ou o que estou movendo agora) e, para o Mestre, qualquer NPC.
// Devolve o nome do personagem da vez ou null.
export function vezQueMeToca({ jogadorDaVez, meuNome, nomeMovimento = '', isMestre = false, personagens = {} } = {}) {
    const nome = jogadorDaVez && jogadorDaVez.nome;
    if (!nome) return null;
    if (mesmoNome(nome, meuNome) || (nomeMovimento && mesmoNome(nome, nomeMovimento))) return nome;
    const ficha = jogadorDaVez.ficha || (personagens || {})[nome];
    if (isMestre && ehNpc(ficha)) return nome;
    return null;
}

// Ataques esperando a MINHA escolha de defesa (services/escolhaDefesa.js > pedidosVisiveis): eu e, para o Mestre, os NPCs.
export function defesasQueMeTocam(pedidos, { meuNome, isMestre = false, personagens = {} } = {}) {
    const lista = [];
    (Array.isArray(pedidos) ? pedidos : []).forEach((p) => {
        if (!p || !p.id || !Array.isArray(p.alvos)) return;
        p.alvos.forEach((alvo) => {
            if (p.escolhas && p.escolhas[alvo]) return;
            if (mesmoNome(alvo, meuNome) || (isMestre && ehNpc((personagens || {})[alvo]))) lista.push({ id: `${p.id}|${alvo}`, atacante: p.atacante || '', alvo });
        });
    });
    return lista;
}

// O texto do aviso, na voz de quem avisa. tipo: 'vez' | 'lembrete' | 'defesa'.
export function mensagemAusente(tipo, { nome = '', atacante = '', alvo = '', meuNome = '', persona = 'sexta' } = {}) {
    const bb = persona === 'bb';
    const ehEu = !alvo || mesmoNome(alvo, meuNome);
    const npc = nome && !mesmoNome(nome, meuNome);
    if (tipo === 'defesa') {
        return {
            titulo: ehEu ? `🛡️ ${atacante || 'Alguém'} te atacou!` : `🛡️ ${atacante || 'Alguém'} atacou ${alvo}!`,
            corpo: bb ? 'Esquiva ou Bloqueio? Escolhe logo, que eu não vou escolher por você~' : 'Volte e escolha Esquiva ou Bloqueio. O golpe espera a sua resposta.',
        };
    }
    if (tipo === 'lembrete') {
        return {
            titulo: npc ? `⏳ Ainda é a vez de ${nome}` : '⏳ Ainda é a sua vez',
            corpo: bb ? 'A mesa inteira está te esperando, sabia? Que vergonha~' : 'A mesa ainda está esperando por você.',
        };
    }
    return {
        titulo: npc ? `⚔️ Vez de ${nome}` : `⚔️ Sua vez${meuNome ? `, ${meuNome}` : ''}!`,
        corpo: bb ? 'Volta pra mesa! Não me faça esperar~' : 'Pode voltar para a mesa. Eu seguro as pontas até você chegar.',
    };
}
