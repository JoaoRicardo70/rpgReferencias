// ==========================================
// 🤝 AJUDAR (aplicação). Grava a ajuda na ficha do aliado e a tira quando ele ataca (core/ajudar.js).
// ==========================================
import useStore from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarFichaSilencioso } from './firebase-sync';
import { ALCANCE_AJUDAR, ajudasContra, ajudasDepoisDoAtaque, mesmoPersonagem, somarAjuda } from '../core/ajudar';
import { valoresDeEfeitos, montarContextoDeCombate } from '../core/efeitosCondicionais';
import { semComoEsquivar } from '../core/evasao';
import { getPosicaoEntidade, distanciaQuadrados } from '../core/alcance';
import { acoesEmFalta } from '../core/acoesTecnica';

const estado = () => useStore.getState?.() || {};

function fichaDe(nome) {
    const s = estado();
    if (mesmoPersonagem(nome, s.meuNome)) return s.minhaFicha || null;
    const todos = s.personagens || {};
    return todos[nome] || todos[Object.keys(todos).find(n => mesmoPersonagem(n, nome))] || null;
}

// O que Ajudar custa e alcança para esta ficha: { tipo: 'padrao' | 'bonus', alcance }.
export function configDeAjudar(ficha) {
    const alcance = Math.max(0, ...valoresDeEfeitos(ficha, 'ajudar_bonus', { contexto: montarContextoDeCombate(ficha) }).map(v => Math.floor(Number(v)) || 0));
    return alcance > 0 ? { tipo: 'bonus', alcance } : { tipo: 'padrao', alcance: ALCANCE_AJUDAR };
}

// Por que não dá para ajudar agora (null = pode). Sem as duas posições no Mapa, a distância não é cobrada.
export function motivoNaoPodeAjudar({ ficha, fichaAlvo, alcance }) {
    if (!fichaAlvo) return 'Mire no Mapa o inimigo que o seu aliado vai atacar.';
    if (semComoEsquivar(ficha)) return 'Você não consegue se mexer para ajudar.';
    const { cenario } = estado();
    const cenaId = cenario?.ativa || 'default';
    const [eu, ele] = [ficha, fichaAlvo].map((f) => { const p = getPosicaoEntidade(f, cenaId); return p && p.cenaId === cenaId ? p : null; });
    if (!eu || !ele) return null;
    const d = distanciaQuadrados(eu, ele, cenario?.lista?.[cenaId]?.escala || 1.5);
    return d > alcance ? `Longe demais para ajudar: ${d} quadrado(s) do inimigo, e o seu alcance é ${alcance}.` : null;
}

const gravarAjudas = (nome, lista) => {
    const s = estado();
    if (mesmoPersonagem(nome, s.meuNome)) {
        s.updateFicha((f) => { if (!f.combate) f.combate = {}; f.combate.ajudas = lista; });
        salvarFichaSilencioso();
    } else salvarCamposPersonagem(nome, { 'combate/ajudas': lista });
};

// `gastar(tipo)` desconta a Ação da ficha de quem ajuda. → { ok, erro?, cancelado? }
export function ajudarAliado({ nome, ficha, aliado, alvo, gastar }) {
    const fichaAliado = fichaDe(aliado);
    if (!fichaAliado) return { ok: false, erro: 'Escolha o aliado que você vai ajudar.' };
    const cfg = configDeAjudar(ficha);
    const erro = motivoNaoPodeAjudar({ ficha, fichaAlvo: alvo ? fichaDe(alvo) : null, alcance: cfg.alcance });
    if (erro) return { ok: false, erro };
    const falta = acoesEmFalta(ficha, [cfg.tipo]);
    if (falta.length > 0 && !window.confirm(`Sem ${falta.join(' e ')} disponível. Ajudar mesmo assim?`)) return { ok: false, cancelado: true };
    gastar(cfg.tipo);
    gravarAjudas(aliado, somarAjuda(fichaAliado, { de: nome, alvo }));
    enviarParaFeed({ tipo: 'sistema', nome, ts: Date.now(), texto: `🤝 ${nome} ajuda ${aliado} contra ${alvo}: +1 vantagem no próximo ataque.` });
    return { ok: true };
}

// 🦾 `nome` atacou: o Braço Morto (core/nervos.js) já valeu.
export function gastarBracoMorto(nome, ficha) {
    if (!ficha?.combate?.bracoMorto) return;
    const s = estado();
    if (mesmoPersonagem(nome, s.meuNome)) { s.updateFicha((f) => { delete f.combate.bracoMorto; }); salvarFichaSilencioso(); } else salvarCamposPersonagem(nome, { 'combate/bracoMorto': null });
}

// O Acerto de `nome` contra `alvo` foi rolado: as ajudas contra ele acabaram.
export function gastarAjudas(nome, ficha, alvo) {
    if (alvo && ajudasContra(ficha, alvo).length > 0) gravarAjudas(nome, ajudasDepoisDoAtaque(ficha, alvo));
}
