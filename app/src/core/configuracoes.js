// ==========================================
// ⚙️ CONFIGURAÇÕES DO APARELHO — lógica pura. Volumes, tamanho da interface e animações. Tudo fica só neste navegador
// (cada jogador ajusta o seu, sem mudar a tela dos outros). Estilo visual, navegação, cores do dado e teclas de atalho
// têm os próprios módulos (temasApp, modoNavegacao, coresDado, atalhos).
// ==========================================

import { IDS_VOZES_NEURAIS, VOZ_NEURAL_PADRAO } from './vozNeural.js';
import { IDS_VOZES_AZURE, VOZ_AZURE_PADRAO } from './vozAzure.js';

export const CHAVE_CONFIG = 'rpg_config';
export const CHAVE_VOLUME_MUSICA = 'rpg_volume_musica';

export const PADROES_CONFIG = {
    volumeVozes: 100,     // % aplicado por cima do volume individual de cada jogador (0-100)
    volumeSexta: 100,     // % da voz da Sexta-Feira (0-100)
    velocidadeSexta: 120, // % da velocidade da fala da Sexta-Feira (70-180); 100 = a do navegador, que soa arrastada
    // 🎙️ Voz da Sexta-Feira: natural da Microsoft (Azure), neural do Gemini (ambas com a chave do Mestre; se uma falha,
    // tenta a outra e depois a do navegador) ou só a do navegador.
    vozSexta: 'azure',
    vozAzureNome: VOZ_AZURE_PADRAO,
    vozNeuralNome: VOZ_NEURAL_PADRAO,
    // 📞 Na chamada, começar a falar enquanto ela fala corta a fala dela (melhor com fone: com caixa de som ela pode se ouvir).
    interromperFalando: false,
    tamanhoInterface: 100, // % de zoom do app (80-130)
    reduzirAnimacoes: false,
    // 🎲 Animação do dado: física (cai, quica e rola), simples (arremesso fixo) ou desligada.
    dadoModo: 'fisica',
    // Efeitos nos resultados especiais (crítico, fatal, falha): intensos (tremor, faíscas, brasas), suaves ou desligados.
    dadoEfeitos: 'intensos',
    // Lançar o dado com a mão: arrastar e soltar (senão ele é lançado sozinho).
    dadoMao: false,
    // 🔔 Notificações no celular/PC (core/notificacoes.js), com o app em segundo plano: resposta da Sexta/BB e recados.
    notificarSexta: true,
    notificarRecados: true,
    // 🔔 O que a Sexta-Feira avisa sozinha (core/avisosSexta.js): tudo, só o essencial ou nada.
    avisosSexta: 'tudo'
};

export const OPCOES_ENUM_CONFIG = {
    dadoModo: ['fisica', 'simples', 'desligado'],
    dadoEfeitos: ['intensos', 'suaves', 'desligados'],
    vozSexta: ['azure', 'neural', 'navegador'],
    avisosSexta: ['tudo', 'essencial', 'nada'],
    vozAzureNome: IDS_VOZES_AZURE,
    vozNeuralNome: IDS_VOZES_NEURAIS
};

export const LIMITES_CONFIG = {
    volumeVozes: [0, 100],
    volumeSexta: [0, 100],
    velocidadeSexta: [70, 180],
    tamanhoInterface: [80, 130]
};

const ouvintes = new Set();

const limitar = (n, [min, max]) => Math.min(max, Math.max(min, n));

function normalizar(bruto, base = PADROES_CONFIG) {
    const saida = { ...base };
    if (!bruto || typeof bruto !== 'object') return saida;
    Object.keys(LIMITES_CONFIG).forEach(k => {
        const n = Number(bruto[k]);
        if (bruto[k] !== undefined && bruto[k] !== null && bruto[k] !== '' && Number.isFinite(n)) saida[k] = limitar(Math.round(n), LIMITES_CONFIG[k]);
    });
    if (typeof bruto.reduzirAnimacoes === 'boolean') saida.reduzirAnimacoes = bruto.reduzirAnimacoes;
    if (typeof bruto.dadoMao === 'boolean') saida.dadoMao = bruto.dadoMao;
    if (typeof bruto.interromperFalando === 'boolean') saida.interromperFalando = bruto.interromperFalando;
    if (typeof bruto.notificarSexta === 'boolean') saida.notificarSexta = bruto.notificarSexta;
    if (typeof bruto.notificarRecados === 'boolean') saida.notificarRecados = bruto.notificarRecados;
    Object.keys(OPCOES_ENUM_CONFIG).forEach(k => { if (OPCOES_ENUM_CONFIG[k].includes(bruto[k])) saida[k] = bruto[k]; });
    return saida;
}

export function lerConfig(storage) {
    try {
        const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        return normalizar(s ? JSON.parse(s.getItem(CHAVE_CONFIG) || '{}') : {});
    } catch (e) { return { ...PADROES_CONFIG }; }
}

// Muda um ou mais campos, grava e avisa quem escuta. Devolve a configuração nova.
export function salvarConfig(parcial, storage) {
    // Valor ruim em `parcial` não apaga o que já estava salvo: cai no valor atual (não no padrão).
    const nova = normalizar(parcial, lerConfig(storage));
    try { (storage || localStorage).setItem(CHAVE_CONFIG, JSON.stringify(nova)); } catch (e) { /* sem storage: vale só nesta sessão */ }
    ouvintes.forEach(fn => fn(nova));
    return nova;
}

export function restaurarConfig(storage) {
    try { (storage || localStorage).removeItem(CHAVE_CONFIG); } catch (e) { /* sem storage */ }
    const padrao = { ...PADROES_CONFIG };
    ouvintes.forEach(fn => fn(padrao));
    return padrao;
}

export function assinarConfig(fn) {
    ouvintes.add(fn);
    return () => ouvintes.delete(fn);
}

// Fração 0-1 pra multiplicar volumes.
export const fracaoVolumeVozes = (config) => (config || lerConfig()).volumeVozes / 100;
export const fracaoVolumeSexta = (config) => (config || lerConfig()).volumeSexta / 100;
export const fracaoVelocidadeSexta = (config) => (config || lerConfig()).velocidadeSexta / 100;

// ----- Volume da música (Jukebox): mesma chave de sempre, agora com aviso pra tela de Configurações e o player ficarem juntos -----
const ouvintesMusica = new Set();

export function lerVolumeMusica(storage) {
    try {
        const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        const salvo = parseInt(s ? s.getItem(CHAVE_VOLUME_MUSICA) : null, 10);
        if (Number.isFinite(salvo)) return Math.min(100, Math.max(0, salvo));
    } catch (e) { /* sem localStorage */ }
    return 60;
}

export function salvarVolumeMusica(valor, storage) {
    const v = Math.min(100, Math.max(0, Math.round(Number(valor)) || 0));
    try { (storage || localStorage).setItem(CHAVE_VOLUME_MUSICA, String(v)); } catch (e) { /* sem localStorage */ }
    ouvintesMusica.forEach(fn => fn(v));
    return v;
}

export function assinarVolumeMusica(fn) {
    ouvintesMusica.add(fn);
    return () => ouvintesMusica.delete(fn);
}

// ----- Efeitos visuais: zoom da interface e animações reduzidas -----
export function aplicarConfigVisual(config, doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d || !d.documentElement) return;
    const c = config || lerConfig();
    // `zoom` escala a página inteira (fontes, caixas, imagens) sem refazer o layout.
    d.documentElement.style.zoom = c.tamanhoInterface === 100 ? '' : String(c.tamanhoInterface / 100);
    if (d.body) d.body.classList.toggle('reduzir-animacoes', !!c.reduzirAnimacoes);
}

// Configuração efetiva da animação do dado. "Reduzir animações" vence: dado simples, sem efeitos e sem lançar com a mão.
export function getConfigDado(config) {
    const c = config || lerConfig();
    if (c.reduzirAnimacoes) return { modo: c.dadoModo === 'desligado' ? 'desligado' : 'simples', efeitos: 'desligados', mao: false };
    return { modo: c.dadoModo, efeitos: c.dadoEfeitos, mao: !!c.dadoMao && c.dadoModo === 'fisica' };
}
