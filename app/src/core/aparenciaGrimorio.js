// ==========================================
// 📖 GRIMÓRIO — lógica pura do estilo "livro" (Perfil > Aparência) e das cores da carta e das barras da ficha.
// - Cor de energia e da página: preferência deste aparelho (localStorage 'rpg_grimorio'), viram variáveis CSS no <body>.
// - Moldura "Carta (prata)", metal, estrelas e barras vitais: ficam na ficha (estetica.carta / estetica.coresBarras),
//   então todo mundo na mesa vê a carta com as cores que o dono escolheu.
// - Proteção de contraste: uma cor que sumiria no fundo é clareada (ou escurecida) só o necessário, mantendo o tom.
// ==========================================

export const CHAVE_GRIMORIO = 'rpg_grimorio';

export const ENERGIAS_GRIMORIO = [
    { nome: 'Ouro', cor: '#E3B866' }, { nome: 'Âmbar', cor: '#FFB020' }, { nome: 'Brasa', cor: '#FF8A3D' },
    { nome: 'Carmesim', cor: '#D9534F' }, { nome: 'Sangue', cor: '#A3122A' }, { nome: 'Rosa', cor: '#FF6FB5' },
    { nome: 'Arcano', cor: '#9B7BFF' }, { nome: 'Sombra', cor: '#6B4FD8' }, { nome: 'Safira', cor: '#3D7BFF' },
    { nome: 'Gelo', cor: '#5BC8E8' }, { nome: 'Esmeralda', cor: '#2ECC9A' }, { nome: 'Veneno', cor: '#7BCB6A' },
    { nome: 'Prata', cor: '#C9D1DC' }
];

export const PAGINAS_GRIMORIO = [
    { nome: 'Pergaminho escuro', cor: '#1E1914' }, { nome: 'Sépia', cor: '#2E2117' }, { nome: 'Vinho', cor: '#261318' },
    { nome: 'Azul noite', cor: '#121A2B' }, { nome: 'Musgo', cor: '#172019' }, { nome: 'Ônix', cor: '#15171C' },
    { nome: 'Ameixa', cor: '#221627' }, { nome: 'Grafite', cor: '#1C1C1F' }, { nome: 'Petróleo', cor: '#10211F' },
    { nome: 'Terracota', cor: '#2A1612' }
];
// Os componentes do app foram feitos para fundo escuro (letra clara fixa em muitos lugares), então a página do Grimório
// é sempre escura: uma cor livre clara demais é escurecida até a letra clara continuar bem legível. O papel da ficha
// continua com a cor que cada um escolhe no Estilo dela.
const TINTA = '#ede4d6';
export const TINTA_GRIMORIO = TINTA;

export const METAIS_CARTA = [
    { id: 'prata', nome: 'Prata', tons: ['#0B0C10', '#4F545C', '#A3A8B0', '#DFE2E7', '#FFFFFF'] },
    { id: 'ouro', nome: 'Ouro', tons: ['#140B02', '#5E3D0E', '#B8862F', '#ECC76A', '#FFF6D6'] },
    { id: 'bronze', nome: 'Bronze', tons: ['#120804', '#4F2C16', '#9A5F35', '#D39A68', '#F8DCC0'] },
    { id: 'onix', nome: 'Ônix', tons: ['#030304', '#1B1A1F', '#3E3C45', '#77737F', '#C3BFC9'] }
];

export const PADRAO_GRIMORIO = { energia: '#E3B866', pagina: '#1E1914' };
export const PADRAO_CARTA = { moldura: 'classica', corPropria: '#7B3FE4', metal: 'prata', metalLivre: '#7A8CA8', estrelas: 'metal', estrelaLivre: '#FFD36B' };
// As cores que as barras da ficha sempre tiveram.
export const CORES_BARRAS_PADRAO = { vida: '#ff0000', mana: '#0000ff', aura: '#aa00ff', chakra: '#00cc00', corpo: '#000000' };
export const VITAIS_COLORIVEIS = [
    { id: 'vida', nome: 'Vida' }, { id: 'mana', nome: 'Mana' }, { id: 'aura', nome: 'Aura' },
    { id: 'chakra', nome: 'Chakra' }, { id: 'corpo', nome: 'Corpo' }
];

const AZUL_CLASSICO = '#2B4A8F';

// ---------- cores ----------
export function corValida(cor) {
    return typeof cor === 'string' && /^#[0-9a-fA-F]{6}$/.test(cor.trim());
}
function corOu(cor, padrao) { return corValida(cor) ? cor.trim() : padrao; }

export function rgbDe(cor) {
    const h = String(cor || '#000000').replace('#', '');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0);
}
export function hexDe([r, g, b]) {
    return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
export function luminancia(cor) {
    const [r, g, b] = rgbDe(cor).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contraste(a, b) {
    const la = luminancia(a), lb = luminancia(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
export function escurecer(cor, f) { return hexDe(rgbDe(cor).map(v => v * (1 - f))); }
export function clarear(cor, f) { return hexDe(rgbDe(cor).map(v => v + (255 - v) * f)); }

function paraHsl(cor) {
    const [r, g, b] = rgbDe(cor).map(v => v / 255);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d) % 6 : (mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
    return [(h * 60 + 360) % 360, s, l];
}
function deHsl(h, s, l) {
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return hexDe([(r + m) * 255, (g + m) * 255, (b + m) * 255]);
}

// Proteção de contraste: devolve a cor como está se já se destaca do fundo; senão mexe só na luminosidade (o tom fica)
// até atingir o mínimo. sentido: 'clarear' só clareia; 'relativo' afasta para o lado em que a cor já está; sem sentido,
// clareia sobre fundo escuro e escurece sobre fundo claro.
export function garantirContraste(cor, fundo, minimo, sentido) {
    if (!corValida(cor) || !corValida(fundo)) return cor;
    if (contraste(cor, fundo) >= minimo) return cor;
    const [h, s, l] = paraHsl(cor);
    const primeiro = sentido === 'clarear' ? true : (sentido === 'relativo' ? luminancia(cor) >= luminancia(fundo) : luminancia(fundo) < 0.3);
    for (const subir of [primeiro, !primeiro]) {
        for (let i = 1; i <= 66; i++) {
            const c = deHsl(h, s, subir ? Math.min(1, l + i * 0.015) : Math.max(0, l - i * 0.015));
            if (contraste(c, fundo) >= minimo) return c;
        }
    }
    return luminancia(fundo) < 0.3 ? '#ffffff' : '#000000';
}

// Só vale avisar o jogador quando a correção é perceptível.
export function mudouMuito(a, b) {
    const x = luminancia(a) + 0.05, y = luminancia(b) + 0.05;
    return Math.max(x, y) / Math.min(x, y) > 1.7;
}

// Texto legível em cima de uma cor (barra, botão). Branco sai como '#fff', que é o que as barras da ficha usam para
// ligar a sombra no texto.
export function textoSobre(cor) {
    return contraste(cor, '#ffffff') >= contraste(cor, '#1c140a') ? '#fff' : '#1c140a';
}

// ---------- preferência do aparelho: energia e página ----------
export function normalizarGrimorio(bruto) {
    const b = bruto && typeof bruto === 'object' ? bruto : {};
    const pagina = corOu(b.pagina, PADRAO_GRIMORIO.pagina);
    return { energia: corOu(b.energia, PADRAO_GRIMORIO.energia), pagina: garantirContraste(pagina, TINTA, 7, 'relativo') };
}

export function lerGrimorio(storage) {
    try {
        const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        const txt = s ? s.getItem(CHAVE_GRIMORIO) : null;
        return normalizarGrimorio(txt ? JSON.parse(txt) : null);
    } catch (e) { return normalizarGrimorio(null); }
}

export function salvarGrimorio(escolha, storage) {
    const limpo = normalizarGrimorio(escolha);
    try {
        const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        if (s) s.setItem(CHAVE_GRIMORIO, JSON.stringify(limpo));
    } catch (e) { /* sem espaço: segue só na tela */ }
    return limpo;
}

// Variáveis CSS do estilo Grimório a partir da energia e da página escolhidas. Página e fundo (em volta das páginas)
// são escuros, com letra clara; o destaque é protegido contra a página (onde fica quase tudo) e contra o fundo.
export function variaveisDoGrimorio(escolha) {
    const { energia, pagina } = normalizarGrimorio(escolha);
    const fundo = escurecer(pagina, 0.45);
    const energiaTexto = garantirContraste(energia, pagina, 3.2);
    const energiaNoFundo = garantirContraste(energia, fundo, 3.2);
    const [r, g, b] = rgbDe(energiaTexto);
    return {
        '--grim-energia': energia,
        '--grim-energia-texto': energiaTexto,
        '--grim-energia-fundo': energiaNoFundo,
        '--grim-sobre-energia': textoSobre(energia),
        '--grim-pagina': pagina,
        '--grim-fundo': fundo,
        '--grim-tinta': TINTA,
        '--grim-tinta-suave': '#b3a48c',
        '--grim-tinta-fundo': TINTA,
        '--grim-linha': '#3a3026',
        '--cor-primaria': energiaTexto,
        '--cor-primaria-rgb': `${r}, ${g}, ${b}`,
        '--cor-destaque': energiaTexto,
        '--border-primary': '#3a3026',
        '--shadow-primary': `rgba(${r}, ${g}, ${b}, 0.25)`
    };
}

export const NOMES_VARIAVEIS_GRIMORIO = Object.keys(variaveisDoGrimorio(PADRAO_GRIMORIO));

export function aplicarVariaveisGrimorio(escolha, alvo) {
    const el = alvo || (typeof document !== 'undefined' ? document.body : null);
    if (!el || !el.style) return;
    const vars = variaveisDoGrimorio(escolha);
    Object.keys(vars).forEach(k => el.style.setProperty(k, vars[k]));
}

export function limparVariaveisGrimorio(alvo) {
    const el = alvo || (typeof document !== 'undefined' ? document.body : null);
    if (!el || !el.style) return;
    NOMES_VARIAVEIS_GRIMORIO.forEach(k => el.style.removeProperty(k));
}

export function nomeDaCor(lista, cor) {
    const achou = lista.find(x => x.cor.toLowerCase() === String(cor || '').toLowerCase());
    return achou ? achou.nome : 'Livre';
}

// ---------- carta (salva na ficha) ----------
export function normalizarCarta(bruta) {
    const c = bruta && typeof bruta === 'object' ? bruta : {};
    return {
        moldura: c.moldura === 'propria' ? 'propria' : 'classica',
        corPropria: corOu(c.corPropria, PADRAO_CARTA.corPropria),
        metal: c.metal === 'livre' || METAIS_CARTA.some(m => m.id === c.metal) ? c.metal : 'prata',
        metalLivre: corOu(c.metalLivre, PADRAO_CARTA.metalLivre),
        estrelas: ['metal', 'brancas', 'propria'].includes(c.estrelas) ? c.estrelas : 'metal',
        estrelaLivre: corOu(c.estrelaLivre, PADRAO_CARTA.estrelaLivre)
    };
}

export function cartaPersonalizada(bruta) {
    const c = normalizarCarta(bruta);
    return c.moldura !== 'classica' || c.metal !== 'prata' || c.estrelas !== 'metal';
}

export function tonsDoMetal(cor) {
    return [escurecer(cor, 0.88), escurecer(cor, 0.5), cor, clarear(cor, 0.4), clarear(cor, 0.8)];
}

// Cores finais das camadas da carta. As camadas são relevo em cinza pintado por "luz dura" (hard-light): a cor-base
// fica no meio-tom, o relevo escurece as sombras e clareia o brilho. Metal escuro tem o brilho limitado (multiply) para
// o ônix não estourar em branco.
export function calcularCoresCarta(bruta) {
    const c = normalizarCarta(bruta);
    const corPainel = c.moldura === 'propria' ? c.corPropria : AZUL_CLASSICO;
    // Na carta o painel aparece bem mais escuro que a cor pura (o relevo puxa para a sombra).
    const painelNaCarta = escurecer(corPainel, 0.58);
    const metalEscolhido = c.metal === 'livre' ? tonsDoMetal(c.metalLivre) : METAIS_CARTA.find(m => m.id === c.metal).tons;
    const metalSeguro = garantirContraste(metalEscolhido[2], painelNaCarta, 1.3, 'relativo');
    const tons = metalSeguro.toLowerCase() === metalEscolhido[2].toLowerCase() ? metalEscolhido : tonsDoMetal(metalSeguro);
    const corMetal = rgbDe(tons[2]);
    const maior = Math.max(...corMetal) / 255;
    const brilho = Math.min(1, Math.max(maior + 0.02, 0.45 + maior * 0.8));
    const estrelaEscolhida = c.estrelas === 'propria' ? c.estrelaLivre : (c.estrelas === 'brancas' ? '#F4F5F7' : tons[3]);
    const corEstrela = garantirContraste(estrelaEscolhida, painelNaCarta, 2.6, 'clarear');
    return {
        tingirPainel: c.moldura === 'propria',
        corPainel,
        metalBase: hexDe(corMetal.map(v => v / brilho)),
        metalBrilho: hexDe([brilho * 255, brilho * 255, brilho * 255]),
        metalMeio: tons[2],
        metalClaro: tons[3],
        corEstrela,
        metalAjustado: mudouMuito(metalSeguro, metalEscolhido[2]),
        estrelaAjustada: mudouMuito(corEstrela, estrelaEscolhida)
    };
}

// ---------- barras vitais (salvas na ficha) ----------
export function corDaBarra(coresBarras, id) {
    const padrao = CORES_BARRAS_PADRAO[id] || '#888888';
    const escolhida = coresBarras && typeof coresBarras === 'object' ? coresBarras[id] : null;
    return corOu(escolhida, padrao);
}

// Cor da barra e o texto legível por cima dela. Sem escolha, fica exatamente como sempre foi (texto branco).
export function estiloDaBarra(coresBarras, id) {
    const cor = corDaBarra(coresBarras, id);
    const escolhida = coresBarras && typeof coresBarras === 'object' && corValida(coresBarras[id]);
    return { cor, texto: escolhida ? textoSobre(cor) : '#fff' };
}
