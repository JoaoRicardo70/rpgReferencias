// ==========================================
// 🔒 ACESSO À ARMA ESPIRITUAL / FANTASMA NOBRE — lógica pura.
// Nem todo personagem tem uma Arma Espiritual: quem NÃO tem acesso nem enxerga os capítulos dela na
// Ficha Definitiva (só Arsenal Místico e Suprimentos). O Mestre/Co-Mestre concede o acesso por
// personagem (ficha.armaEspiritual.acessoArma). O Mestre sempre vê tudo.
// ==========================================

const CAMPOS_TEXTO = ['nome', 'epiteto', 'cantico', 'danoBase', 'avatarHumano', 'avatarArma'];
const CAMPOS_LISTA = ['passivas', 'runas', 'formas', 'formasVerdadeiras', 'passivasVerdadeira', 'runasVerdadeira', 'passivasFantasma', 'runasFantasma'];

// A Arma Espiritual já foi preenchida? (usado só pra fichas ANTIGAS, sem a flag de acesso: quem já
// tinha uma Arma montada continua com acesso; quem nunca teve, não.)
export function armaEspiritualTemConteudo(arma) {
    if (!arma || typeof arma !== 'object') return false;
    if (CAMPOS_TEXTO.some(c => typeof arma[c] === 'string' && arma[c].trim() !== '')) return true;
    return CAMPOS_LISTA.some(c => Array.isArray(arma[c]) && arma[c].length > 0);
}

// Valor explícito da flag quando existe; senão deriva do conteúdo (fichas antigas).
export function temAcessoArmaEspiritual(ficha) {
    const arma = ficha && ficha.armaEspiritual;
    if (arma && typeof arma.acessoArma === 'boolean') return arma.acessoArma;
    return armaEspiritualTemConteudo(arma);
}

// Quem enxerga os capítulos da Arma Espiritual: o Mestre sempre; o jogador só com acesso.
export function podeVerArmaEspiritual(ficha, isMestre) {
    return !!isMestre || temAcessoArmaEspiritual(ficha);
}

// Capítulos visíveis: sem acesso, só os que não são da Arma Espiritual.
export function filtrarCapitulos(capitulos, idsArma, podeVerArma) {
    return podeVerArma ? capitulos : capitulos.filter(c => !idsArma.includes(c.id));
}

// Aba efetiva: se a escolhida não está disponível (ex.: acesso retirado), cai na primeira visível.
export function resolverAbaVisivel(abaId, capitulosVisiveis) {
    if (capitulosVisiveis.some(c => c.id === abaId)) return abaId;
    return capitulosVisiveis.length > 0 ? capitulosVisiveis[0].id : abaId;
}

// ==========================================
// ⚜️ DUAS RELÍQUIAS: a Arma Espiritual (ficha.armaEspiritual: Base → Forma Verdadeira) e o Fantasma Nobre
// (ficha.fantasmaNobre: Base → Forma Verdadeira → Fantasma Nobre, o 3º estágio). Os campos são os mesmos nas duas.
// O personagem nasce com uma OU outra, mas pode ter a outra criada com Magia/Poder (ex.: a EA de Fantasma Nobre e uma
// Arma Espiritual feita pelos próprios poderes). Só UMA fica em uso por vez: equipar uma guarda a outra.
// Fichas antigas: tudo estava em armaEspiritual (com o 3º estágio lá dentro); continua valendo até o Mestre mover.
// ==========================================
export const RELIQUIAS = [
    { chave: 'armaEspiritual', label: 'Arma Espiritual', icon: '🗡️', estados: ['base', 'verdadeira'] },
    { chave: 'fantasmaNobre', label: 'Fantasma Nobre', icon: '⚜️', estados: ['base', 'verdadeira', 'fantasma'] },
];
export const OUTRA_RELIQUIA = { armaEspiritual: 'fantasmaNobre', fantasmaNobre: 'armaEspiritual' };

export function temAcessoFantasmaNobre(ficha) {
    const fn = ficha && ficha.fantasmaNobre;
    return !!(fn && typeof fn === 'object' && fn.acesso === true);
}

export function temAcessoReliquia(ficha, chave) {
    return chave === 'fantasmaNobre' ? temAcessoFantasmaNobre(ficha) : temAcessoArmaEspiritual(ficha);
}

// Qual relíquia o motor (Scouter, dano, contrato, Livro, hotbar) lê: o Fantasma Nobre equipado; senão a Arma Espiritual
// (com acesso); senão o Fantasma Nobre (guardado, para poder equipar); senão a Arma (sem nada).
export function chaveReliquiaEmUso(ficha) {
    if (temAcessoFantasmaNobre(ficha) && ficha.fantasmaNobre.equipada === true) return 'fantasmaNobre';
    if (temAcessoArmaEspiritual(ficha)) return 'armaEspiritual';
    if (temAcessoFantasmaNobre(ficha)) return 'fantasmaNobre';
    return 'armaEspiritual';
}

export function reliquiaEmUso(ficha) {
    return ficha ? ficha[chaveReliquiaEmUso(ficha)] : undefined;
}

// A relíquia está equipada (e em uso)? Arma Espiritual: campo ausente = equipada (fichas antigas). Fantasma Nobre: só com true.
export function reliquiaEstaEquipada(ficha, chave) {
    const r = ficha && ficha[chave];
    if (!r || typeof r !== 'object' || !temAcessoReliquia(ficha, chave)) return false;
    if (chave === 'fantasmaNobre') return r.equipada === true;
    return r.equipada !== false && chaveReliquiaEmUso(ficha) === 'armaEspiritual';
}

// Equipar/desequipar no RASCUNHO (Immer). Equipar uma guarda a outra. Devolve se ficou equipada.
// Relíquia selada não equipa (nem guarda a outra): o Mestre precisa liberar o selo antes.
export function alternarEquipReliquia(f, chave) {
    if (!f || !temAcessoReliquia(f, chave)) return false;
    const equipar = !reliquiaEstaEquipada(f, chave);
    if (!f[chave] || typeof f[chave] !== 'object') f[chave] = {};
    f[chave].equipada = equipar;
    const outra = OUTRA_RELIQUIA[chave];
    const o = f[outra] && typeof f[outra] === 'object' ? f[outra] : null;
    // Equipar guarda a outra; desequipar não deixa a outra entrar sozinha (Arma Espiritual antiga sem o campo contava como equipada).
    if (o && (equipar || o.equipada === undefined)) o.equipada = false;
    return equipar;
}

// "Arma Espiritual" ou "Fantasma Nobre" (para quando a relíquia em uso não tem nome).
export function nomePadraoReliquia(ficha) {
    return chaveReliquiaEmUso(ficha) === 'fantasmaNobre' ? 'Fantasma Nobre' : 'Arma Espiritual';
}

// A relíquia tem algo além dos selos e do estado de uso? (para o botão de mover/trocar)
const CAMPOS_DE_CONTROLE = ['acessoArma', 'acesso', 'equipada', 'acessoVerdadeira', 'acessoFantasma', 'estadoAtivo', 'trancadaParaJogador'];
export function reliquiaTemConteudo(r) {
    if (!r || typeof r !== 'object') return false;
    return Object.keys(r).some((k) => {
        if (CAMPOS_DE_CONTROLE.includes(k)) return false;
        const v = r[k];
        if (typeof v === 'string') return v.trim() !== '';
        if (Array.isArray(v)) return v.length > 0;
        if (v && typeof v === 'object') return Object.keys(v).length > 0;
        return v === true || (typeof v === 'number' && v !== 0);
    });
}

// Tem coisas do 3º estágio (de antes, quando a Arma Espiritual guardava o Fantasma Nobre)?
export function armaTemTerceiroEstagio(arma) {
    if (!arma || typeof arma !== 'object') return false;
    if (arma.acessoFantasma === true || arma.estadoAtivo === 'fantasma') return true;
    if (typeof arma.danoBaseFantasma === 'string' && arma.danoBaseFantasma.trim()) return true;
    if (['passivasFantasma', 'runasFantasma', 'danoAtributosFantasma'].some(c => Array.isArray(arma[c]) && arma[c].length > 0)) return true;
    const b = arma.efeitosEstados && arma.efeitosEstados.fantasma;
    return !!(b && typeof b === 'object' && Object.keys(b).length > 0);
}

// Troca o conteúdo das duas relíquias no RASCUNHO (mover a Arma Espiritual para o Fantasma Nobre, ou o contrário).
// O acesso vai junto com o conteúdo (acessoArma ⇄ acesso); a que chega vem guardada se a outra não estava em uso.
export function trocarReliquias(f) {
    if (!f) return;
    const ae = f.armaEspiritual && typeof f.armaEspiritual === 'object' ? { ...f.armaEspiritual } : {};
    const fn = f.fantasmaNobre && typeof f.fantasmaNobre === 'object' ? { ...f.fantasmaNobre } : {};
    const acessoAE = temAcessoArmaEspiritual(f);
    const acessoFN = temAcessoFantasmaNobre(f);
    const aeEmUso = reliquiaEstaEquipada(f, 'armaEspiritual');
    const fnEmUso = reliquiaEstaEquipada(f, 'fantasmaNobre');
    const { acessoArma: _a, ...aeSemAcesso } = ae;
    const { acesso: _b, ...fnSemAcesso } = fn;
    f.fantasmaNobre = { ...aeSemAcesso, acesso: acessoAE, equipada: aeEmUso };
    f.armaEspiritual = { ...fnSemAcesso, acessoArma: acessoFN, equipada: fnEmUso };
}

// ==========================================
// 🔓 SELOS DO RELICÁRIO — o que o Mestre/Co-Mestre libera em cada personagem.
// Forma Verdadeira nasce liberada (ausente = sim); o resto nasce selado. Os de dentro só valem com a relíquia liberada.
// ==========================================
export const SELOS_RELICARIO = [
    { id: 'arma', reliquia: 'armaEspiritual', campo: 'acessoArma', label: 'Arma Espiritual', icon: '🗡️' },
    { id: 'armaVerdadeira', reliquia: 'armaEspiritual', campo: 'acessoVerdadeira', label: 'Forma Verdadeira', icon: '👑', depende: 'arma' },
    { id: 'fantasma', reliquia: 'fantasmaNobre', campo: 'acesso', label: 'Fantasma Nobre', icon: '⚜️' },
    { id: 'fantasmaVerdadeira', reliquia: 'fantasmaNobre', campo: 'acessoVerdadeira', label: 'Forma Verdadeira', icon: '👑', depende: 'fantasma' },
    { id: 'fantasmaApice', reliquia: 'fantasmaNobre', campo: 'acessoFantasma', label: '3º estágio', icon: '✨', depende: 'fantasma' },
];

export function lerSelosRelicario(ficha) {
    const ae = (ficha && ficha.armaEspiritual) || {};
    const fn = (ficha && ficha.fantasmaNobre) || {};
    return {
        arma: temAcessoArmaEspiritual(ficha),
        armaVerdadeira: ae.acessoVerdadeira !== false,
        fantasma: temAcessoFantasmaNobre(ficha),
        fantasmaVerdadeira: fn.acessoVerdadeira !== false,
        fantasmaApice: !!fn.acessoFantasma,
    };
}

// ==========================================
// 📚 PARTES DO RELICÁRIO: Arma Espiritual, Fantasma Nobre (os mesmos capítulos, cada uma com a sua relíquia) e Arsenal & Suprimentos.
// ==========================================
export const PARTES_RELICARIO = [
    { id: 'arma', label: 'Arma Espiritual', icon: '🗡️', reliquia: 'armaEspiritual', capitulos: ['altar', 'passivas', 'formas', 'verdadeiras'] },
    { id: 'fantasma', label: 'Fantasma Nobre', icon: '⚜️', reliquia: 'fantasmaNobre', capitulos: ['fn-altar', 'fn-passivas', 'fn-formas', 'fn-verdadeiras'] },
    { id: 'arsenal', label: 'Arsenal & Suprimentos', icon: '🎒', reliquia: null, capitulos: ['arsenal', 'suprimentos'] },
];

// Partes que aparecem: o Mestre vê todas; o jogador vê cada relíquia com o selo dela, e sempre o Arsenal.
export function partesVisiveisRelicario(ficha, isMestre) {
    return PARTES_RELICARIO.filter(p => isMestre || !p.reliquia || temAcessoReliquia(ficha, p.reliquia));
}

// A parte está selada para o jogador? (o Mestre vê, mas com o cadeado à mostra)
export function parteSeladaParaJogador(parte, ficha) {
    return !!(parte && parte.reliquia) && !temAcessoReliquia(ficha, parte.reliquia);
}

export function parteDoCapitulo(capituloId) {
    const p = PARTES_RELICARIO.find(x => x.capitulos.includes(capituloId));
    return p ? p.id : null;
}
