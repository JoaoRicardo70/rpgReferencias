// ==========================================
// 🔏 MARCAS DO GOLPE e IMUNIDADE "EXCETO" — lógica pura.
//
// Uma marca diz QUE TIPO de técnica é um Poder, uma Técnica Elemental ou um item (`marcas: ['selo']`). O golpe leva as marcas
// das fontes que o fazem (Poderes e Técnicas em uso, a arma equipada). Hoje existe a marca Selo (Fuuinjutsu).
// Um personagem pode ser imune a tudo EXCETO a golpes com certas marcas (ex.: as sombras do Limbo só caem com Selo):
//   ficha.combate.imuneExceto = { marcas: ['selo'], origem }   (marcas vazia = imune a todo golpe, sem exceção)
// Quem aplica o golpe (services/posGolpe.js, services/habilidadesEfeitos.js) pergunta aqui antes do Dano e dos estados.
// ==========================================

export const MARCAS = [
    { id: 'selo', rotulo: 'Selo', icone: '🔏', desc: 'Fuuinjutsu: atinge quem só pode ser ferido por selos (como as sombras do Limbo).' },
];
export const IDS_MARCAS = MARCAS.map(m => m.id);

const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []));
const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Ids válidos, sem repetir ("Selo", "selos", "fuuinjutsu" → 'selo').
export function normalizarMarcas(bruto) {
    const saida = new Set();
    lista(bruto).forEach((m) => {
        const t = semAcento(m);
        if (!t) return;
        if (t === 'selo' || t === 'selos' || t === 'fuuinjutsu' || t === 'selamento') saida.add('selo');
        else if (IDS_MARCAS.includes(t)) saida.add(t);
    });
    return IDS_MARCAS.filter(id => saida.has(id));
}

export const rotuloMarca = (id) => { const m = MARCAS.find(x => x.id === id); return m ? `${m.icone} ${m.rotulo}` : String(id || ''); };

// As marcas de um golpe: as de todas as fontes que o fazem (Poderes/Técnicas em uso, arma, item).
export function marcasDasFontes(fontes) {
    const saida = new Set();
    lista(fontes).forEach((f) => { if (f && typeof f === 'object') normalizarMarcas(f.marcas).forEach(m => saida.add(m)); });
    return IDS_MARCAS.filter(id => saida.has(id));
}

// A imunidade "exceto" de uma ficha: { marcas, origem } ou null.
export function imunidadeExceto(ficha) {
    const im = ficha && ficha.combate && ficha.combate.imuneExceto;
    if (!im || typeof im !== 'object') return null;
    return { marcas: normalizarMarcas(im.marcas), origem: String(im.origem || '').slice(0, 80) };
}

// O golpe com estas marcas passa pela imunidade do alvo? '' = passa; senão o texto do Feed.
export function bloqueioPorImunidade(ficha, marcasDoGolpe, nomeAlvo = '') {
    const im = imunidadeExceto(ficha);
    if (!im) return '';
    const marcas = normalizarMarcas(marcasDoGolpe);
    if (im.marcas.some(m => marcas.includes(m))) return '';
    const quem = nomeAlvo || 'O alvo';
    return im.marcas.length
        ? `${quem} só pode ser atingido por ${im.marcas.map(rotuloMarca).join(' ou ')}: o golpe não surtiu efeito`
        : `${quem} é imune a qualquer golpe: o golpe não surtiu efeito`;
}
