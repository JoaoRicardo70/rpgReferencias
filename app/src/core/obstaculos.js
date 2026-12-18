// ==========================================
// 🧱 ESTRUTURAS DO MAPA e ARREMESSO — regras puras.
// Obstáculos de uma cena vêm de dois lugares:
//   • cenário pronto (`cena.fundo`): derivados dos objetos desenhados (core/cenariosGerados.js);
//   • marcados à mão pelo Mestre (ou sugeridos pela IA) em `cena.obstaculos["x_y"] = { t: classe, h: altura em m }`.
//     A marca manual vale por cima do cenário; `t: 'nada'` apaga um obstáculo automático.
// Um arremesso segue uma linha reta (com altura): quem passa ACIMA da altura de um obstáculo não o atinge, e quem é
// jogado para baixo pode bater no chão.
// 💣 Destruição: se ainda sobra força para atravessar (mais casas de voo do que a `forca` da classe), a estrutura quebra,
// o voo continua mais curto e as casas atravessadas viram `t: 'escombros'` (que não atrapalham mais ninguém).
// ==========================================
import { descreverCenario, fundoGeradoDaCena, chaveDoFundo, tamanhoDaCena, TAMANHO_CENARIO } from './cenariosGerados';

export const CLASSES_OBSTACULO = [
    { id: 'leve', nome: 'Leve', exemplo: 'árvore, cerca', dano: 5, altura: 6, forca: 3 },
    { id: 'medio', nome: 'Médio', exemplo: 'casa, carro', dano: 10, altura: 8, forca: 6 },
    { id: 'duro', nome: 'Duro', exemplo: 'prédio, rocha', dano: 15, altura: 20, forca: 10 },
];
export const SEM_OBSTACULO = 'nada';
export const ESCOMBROS = 'escombros';
export const DANO_TOTAL_MAXIMO = 80; // teto somando tudo o que foi atravessado e o impacto final
export const CASAS_POR_QUEBRA = 4; // até quantas casas iguais e seguidas uma mesma quebra atravessa (uma fileira longa custa mais)
export const QUEDA_QUE_MACHUCA = 3; // metros de queda a partir dos quais há dano
export const DANO_CHAO = 10; // % da Vida ao bater no chão, antes da força que sobrou
export const DANO_IMPACTO_MAXIMO = 60; // teto do dano sugerido (o Mestre pode mudar)
export const ALTURA_MAXIMA = 1000;

const classePorId = (id) => CLASSES_OBSTACULO.find(c => c.id === id) || null;
export const chaveCasa = (x, y) => `${x}_${y}`;
const dentro = (x, y, lado = TAMANHO_CENARIO) => x >= 0 && y >= 0 && x < lado && y < lado;

export function limitarAltura(h, padrao = 6) {
    const n = Number(h);
    return Number.isFinite(n) && n > 0 ? Math.min(ALTURA_MAXIMA, Math.round(n * 10) / 10) : padrao;
}

// Objeto desenhado -> obstáculo. Tipos que não estão aqui (flores, arbustos, tufos...) não atrapalham ninguém.
const OBJETOS = {
    predio: { classe: 'duro', nome: 'Prédio', altura: (t) => t * 6, quadrado: true },
    casa: { classe: 'medio', nome: 'Casa', altura: () => 6, quadrado: true },
    arvore: { classe: 'leve', nome: 'Árvore', altura: () => 6 },
    pinheiro: { classe: 'leve', nome: 'Pinheiro', altura: () => 8 },
    carro: { classe: 'medio', nome: 'Carro', altura: () => 1.5 },
    pedra: { classe: 'duro', nome: 'Rocha', altura: (t) => t * 2, minimo: 0.5 },
    pico: { classe: 'duro', nome: 'Montanha', altura: (t) => t * 10, indestrutivel: true },
    cristal: { classe: 'medio', nome: 'Cristal', altura: (t) => t * 3 },
    estalagmite: { classe: 'duro', nome: 'Estalagmite', altura: (t) => t * 3 },
    cacto: { classe: 'leve', nome: 'Cacto', altura: () => 3 },
    tronco: { classe: 'leve', nome: 'Tronco caído', altura: () => 1 },
    poco: { classe: 'medio', nome: 'Poço', altura: () => 1.5 },
};

// Um objeto do cenário pronto -> o obstáculo que ele vira e as casas que ocupa (sem limite de mapa: o 3D também usa para
// os objetos de enfeite em volta do tabuleiro, core/arredores3D.js). null se o objeto não atrapalha ninguém.
export function casasDoObjeto(o) {
    const regra = OBJETOS[o?.tipo];
    if (!regra || (regra.minimo && o.tamanho < regra.minimo)) return null;
    const raio = o.tamanho * (regra.quadrado ? 0.5 : 0.4);
    // `objeto` (e `variante`, `neve`) só dizem o que está desenhado ali, para o 3D dar a forma certa; as regras não os usam.
    const obstaculo = { classe: regra.classe, nome: regra.nome, altura: limitarAltura(regra.altura(o.tamanho)), objeto: o.tipo, ...(o.variante ? { variante: o.variante } : {}), ...(o.neve ? { neve: true } : {}), ...(regra.indestrutivel ? { indestrutivel: true } : {}) };
    const casas = [[Math.floor(o.x), Math.floor(o.y)]]; // a casa do centro sempre conta
    for (let x = Math.floor(o.x - raio); x <= Math.floor(o.x + raio); x++) {
        for (let y = Math.floor(o.y - raio); y <= Math.floor(o.y + raio); y++) {
            const dx = Math.abs(x + 0.5 - o.x);
            const dy = Math.abs(y + 0.5 - o.y);
            if (regra.quadrado ? dx <= raio && dy <= raio : Math.hypot(dx, dy) <= raio) casas.push([x, y]);
        }
    }
    return { obstaculo, casas };
}

const cacheAutomaticos = new Map();
// Obstáculos do cenário pronto: Map "x_y" -> { classe, nome, altura }. O mesmo fundo dá sempre o mesmo resultado.
export function obstaculosAutomaticos(cena) {
    const fundo = fundoGeradoDaCena(cena);
    if (!fundo) return new Map();
    const chave = chaveDoFundo(fundo); // inclui o tamanho quando não é o padrão
    if (cacheAutomaticos.has(chave)) return cacheAutomaticos.get(chave);
    const mapa = new Map();
    const descricao = descreverCenario(fundo);
    const lado = descricao?.tamanho || TAMANHO_CENARIO;
    (descricao?.objetos || []).forEach((o) => {
        const ocupa = casasDoObjeto(o);
        if (!ocupa) return;
        ocupa.casas.forEach(([x, y]) => {
            if (!dentro(x, y, lado)) return;
            const atual = mapa.get(chaveCasa(x, y));
            if (!atual || atual.altura < ocupa.obstaculo.altura) mapa.set(chaveCasa(x, y), ocupa.obstaculo);
        });
    });
    if (cacheAutomaticos.size > 8) cacheAutomaticos.clear();
    cacheAutomaticos.set(chave, mapa);
    return mapa;
}

// Todos os obstáculos da cena. `manuais` (opcional) substitui `cena.obstaculos` (o rascunho que o Mestre está pintando).
export function obstaculosDaCena(cena, manuais) {
    const mapa = new Map(obstaculosAutomaticos(cena));
    const marcas = manuais !== undefined ? manuais : cena?.obstaculos;
    Object.entries(marcas || {}).forEach(([chave, m]) => {
        if (!m) return;
        if (m.t === SEM_OBSTACULO || m.t === ESCOMBROS) { mapa.delete(chave); return; }
        const classe = classePorId(m.t);
        if (classe) mapa.set(chave, { classe: classe.id, nome: `Obstáculo ${classe.nome.toLowerCase()}`, altura: limitarAltura(m.h, classe.altura), ...(m.n ? { nome: String(m.n).slice(0, 30) } : {}) });
    });
    return mapa;
}

// Pinta (ou apaga) uma casa no rascunho. Apagar um obstáculo automático grava 'nada'; apagar uma marca manual a remove.
export function pintarCasa(manuais, cena, x, y, pincel, altura) {
    if (!dentro(x, y, tamanhoDaCena(cena))) return manuais || {};
    const chave = chaveCasa(x, y);
    const novo = { ...(manuais || {}) };
    if (pincel === SEM_OBSTACULO) {
        if (obstaculosAutomaticos(cena).has(chave)) novo[chave] = { t: SEM_OBSTACULO };
        else delete novo[chave];
        return novo;
    }
    const classe = classePorId(pincel);
    if (!classe) return novo;
    novo[chave] = { t: classe.id, h: limitarAltura(altura, classe.altura) };
    return novo;
}

// As casas atravessadas viram escombros. Guarda a marca que havia (`antes`) para o Mestre poder consertar.
export function aplicarDestruicao(manuais, destruidas) {
    const novo = { ...(manuais || {}) };
    (destruidas || []).forEach(({ x, y }) => {
        const chave = chaveCasa(x, y);
        const antes = novo[chave];
        if (antes?.t === ESCOMBROS) return;
        novo[chave] = { t: ESCOMBROS, ...(antes ? { antes } : {}) };
    });
    return novo;
}

export function consertarEscombros(manuais) {
    const novo = {};
    Object.entries(manuais || {}).forEach(([chave, m]) => {
        if (m?.t !== ESCOMBROS) novo[chave] = m;
        else if (m.antes) novo[chave] = m.antes;
    });
    return novo;
}

// A trajetória de um arremesso de `de` {x,y,z} até `para` {x,y,z} (casas; z em metros). `escala` = metros por casa.
// Devolve { destino: {x,y,z}, casas: [[x,y]...] por onde passou, impacto: null | { tipo: 'obstaculo'|'chao', nome, classe, casa, sobra, pct },
//           atravessou: [{ nome, classe, pct }], destruidas: [{x,y}], pctTotal }. `quebrar`: estruturas podem ser atravessadas.
// `forca` (opcional, arremesso automático): força para quebrar separada da distância; sem ela, quem quebra é a distância que sobra.
// `lado`: o tamanho do mapa da cena (a borda para o voo).
export function calcularArremesso({ de, para, obstaculos, escala = 1.5, quebrar = false, forca = null, lado = TAMANHO_CENARIO }) {
    const metrosPorCasa = Number(escala) > 0 ? Number(escala) : 1.5;
    // Alturas com teto: um número absurdo no campo faria a conta dar bilhões de passos e travar o navegador.
    const z0 = Math.min(ALTURA_MAXIMA, Math.max(0, Number(de?.z) || 0));
    const z1 = Math.min(ALTURA_MAXIMA, Math.max(-ALTURA_MAXIMA, Number(para?.z) || 0)); // negativo = jogado com força contra o chão
    const dx = para.x - de.x;
    const dy = para.y - de.y;
    const horizontal = Math.hypot(dx, dy);
    const vertical = Math.abs(z1 - z0) / metrosPorCasa;
    const total = Math.hypot(horizontal, vertical);
    const passos = Math.max(1, Math.ceil(Math.max(horizontal, vertical) * 12));
    const casas = [];
    let anterior = { x: de.x, y: de.y, z: z0 };
    const atravessou = [];
    const destruidas = [];
    let gasto = 0; // força (em casas de voo) consumida quebrando coisas
    let forcaRestante = forca === null ? null : Math.max(0, Number(forca) || 0);
    let rompendo = null; // { assinatura, casas }: a estrutura sendo atravessada agora (as casas dela só custam uma vez)
    const fim = (destino, impacto) => ({
        destino: { x: destino.x, y: destino.y, z: Math.max(0, Math.round(destino.z)) }, casas, impacto, atravessou, destruidas,
        pctTotal: Math.min(DANO_TOTAL_MAXIMO, atravessou.reduce((s, a) => s + a.pct, 0) + (impacto?.pct || 0)),
    });
    const quebrarCasa = (x, y) => { if (!destruidas.some(c => c.x === x && c.y === y)) destruidas.push({ x, y }); };
    if (total === 0) return fim(anterior, null);
    // De pé em cima de uma estrutura e jogado para fora dela: sai pelo telhado sem bater no próprio prédio.
    const telhado = obstaculos?.get(chaveCasa(de.x, de.y));
    let noTelhado = !!telhado && horizontal > 0 && z0 >= telhado.altura && z0 - telhado.altura < 2
        && obstaculos.get(chaveCasa(para.x, para.y))?.altura !== telhado.altura;

    for (let i = 1; i <= passos; i++) {
        const t = i / passos;
        const x = Math.floor(de.x + 0.5 + dx * t);
        const y = Math.floor(de.y + 0.5 + dy * t);
        const z = z0 + (z1 - z0) * t;
        if (!dentro(x, y, lado)) return fim(anterior, null); // a borda do mapa só para o voo
        let sobra = total * (1 - t) - gasto;
        // A força acabou quebrando coisas: o voo termina antes (e quem ia para o chão cai ali, nos escombros).
        if (gasto > 0 && sobra <= 0) {
            if (z1 > 0) return fim(anterior, null);
            // Se ali embaixo há uma estrutura inteira (ele passava por cima), pousa no topo dela, não dentro.
            const embaixo = obstaculos.get(chaveCasa(anterior.x, anterior.y));
            const inteira = embaixo && !destruidas.some(c => c.x === anterior.x && c.y === anterior.y);
            const emCima = !!inteira && anterior.z >= embaixo.altura;
            const piso = emCima ? Math.ceil(embaixo.altura) : 0;
            // Se ainda estava alto, a queda machuca como qualquer outra.
            const queda = anterior.z - piso;
            const base = emCima ? (classePorId(embaixo.classe)?.dano ?? DANO_CHAO) : DANO_CHAO;
            return fim({ ...anterior, z: piso }, queda < QUEDA_QUE_MACHUCA ? null : {
                tipo: emCima ? 'obstaculo' : 'chao', nome: emCima ? embaixo.nome : 'Chão', classe: emCima ? embaixo.classe : 'duro',
                casa: { x: anterior.x, y: anterior.y }, sobra: 0,
                pct: Math.min(DANO_IMPACTO_MAXIMO, base + Math.round(queda / metrosPorCasa)),
            });
        }
        if (x !== anterior.x || y !== anterior.y) casas.push([x, y]);
        const saida = x === de.x && y === de.y;
        const obs = obstaculos?.get(chaveCasa(x, y));
        if (noTelhado) {
            if (obs && obs.altura === telhado.altura) { anterior = { x, y, z: Math.max(z, telhado.altura) }; continue; }
            noTelhado = false;
        }
        // Na casa de saída só conta se estava por cima e desceu sobre ela (quem já está dentro está saindo).
        let bate = !!obs && z < obs.altura && (!saida || z0 >= obs.altura);
        if (!bate) rompendo = null;
        else {
            const assinatura = `${obs.classe}|${obs.nome}|${obs.altura}`;
            const classe = classePorId(obs.classe);
            if (destruidas.some(c => c.x === x && c.y === y)) bate = false;
            else if (rompendo?.assinatura === assinatura && rompendo.casas < CASAS_POR_QUEBRA) { rompendo.casas += 1; quebrarCasa(x, y); bate = false; }
            else if (quebrar && !obs.indestrutivel && classe && (forcaRestante ?? sobra) >= classe.forca) {
                if (forcaRestante === null) { gasto += classe.forca; sobra -= classe.forca; }
                else forcaRestante -= classe.forca;
                rompendo = { assinatura, casas: 1 };
                atravessou.push({ nome: obs.nome, classe: obs.classe, pct: classe.dano });
                quebrarCasa(x, y);
                bate = false;
            }
        }
        if (bate) {
            const porCima = x === anterior.x && y === anterior.y && anterior.z >= obs.altura;
            // Em cima do telhado a altura arredonda para cima, senão ficaria "dentro" da estrutura.
            const destino = porCima ? { x, y, z: Math.ceil(obs.altura) } : { x: anterior.x, y: anterior.y, z: anterior.z };
            const base = classePorId(obs.classe)?.dano ?? 10;
            return fim(destino, {
                tipo: 'obstaculo', nome: obs.nome, classe: obs.classe, casa: { x, y }, sobra: Math.round(sobra),
                pct: Math.min(DANO_IMPACTO_MAXIMO, base + Math.round(sobra)),
            });
        }
        if (z <= 0 && z1 < z0) { // vale também para quem já está no chão e é jogado contra ele (z1 negativo)
            return fim({ x, y, z: 0 }, {
                tipo: 'chao', nome: 'Chão', classe: 'duro', casa: { x, y }, sobra: Math.round(sobra),
                pct: Math.min(DANO_IMPACTO_MAXIMO, DANO_CHAO + Math.round(sobra) + Math.round(z0 / metrosPorCasa)),
            });
        }
        anterior = { x, y, z };
    }
    return fim(anterior, null);
}

// ---------- sugestão da IA ----------
export const PROMPT_DETECTAR_OBSTACULOS = [
    'Esta imagem quadrada é um mapa de batalha de RPG visto de cima.',
    'Liste as estruturas SÓLIDAS contra as quais um personagem arremessado bateria: prédios, casas, muros, rochas, árvores, veículos, pilares, móveis grandes.',
    'NÃO liste chão, rua, grama, água, sombras, flores, enfeites rasteiros nem personagens.',
    'Para cada uma: "tipo" = "leve" (árvore, cerca, móvel), "medio" (casa, carro, muro fino) ou "duro" (prédio, rocha, parede de pedra);',
    '"nome" curto em português; "altura" aproximada em metros; "caixa" = [ymin, xmin, ymax, xmax] justa ao redor dela, em escala de 0 a 1000 sobre a imagem.',
    'Responda somente com o JSON: {"obstaculos":[{"tipo":"duro","nome":"Prédio","altura":15,"caixa":[100,200,250,380]}]}',
].join('\n');

const LIMITE_CAIXAS = 150;
// Resposta da IA -> marcas { "x_y": { t, h, n } }. Lança Error se não houver nada aproveitável.
// `lado`: o tamanho do mapa da cena (as caixas da IA vêm em 0..1000 sobre a imagem inteira).
export function marcasDaRespostaIA(texto, lado = TAMANHO_CENARIO) {
    const bruto = String(texto || '');
    const inicio = bruto.indexOf('{');
    const fimJson = bruto.lastIndexOf('}');
    let dados = null;
    try { dados = JSON.parse(bruto.slice(inicio, fimJson + 1)); } catch (e) { /* tratado abaixo */ }
    const lista = Array.isArray(dados?.obstaculos) ? dados.obstaculos.slice(0, LIMITE_CAIXAS) : null;
    if (!lista) throw new Error('A resposta da IA não veio no formato esperado. Tente de novo.');
    const marcas = {};
    const casa = lado / 1000;
    lista.forEach((o) => {
        const classe = classePorId(String(o?.tipo || '').toLowerCase().replace('é', 'e'));
        const caixa = Array.isArray(o?.caixa) ? o.caixa.map(Number) : [];
        if (!classe || caixa.length !== 4 || !caixa.every(Number.isFinite)) return;
        const [y0, x0, y1, x1] = caixa.map(v => Math.min(1000, Math.max(0, v)) * casa);
        if (x1 <= x0 || y1 <= y0) return;
        // Uma caixa gigante é quase sempre erro (a IA marcando o mapa inteiro).
        if ((x1 - x0) * (y1 - y0) > lado * lado * 0.4) return;
        const marca = { t: classe.id, h: limitarAltura(o.altura, classe.altura), ...(o.nome ? { n: String(o.nome).slice(0, 30) } : {}) };
        const casas = [];
        for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
            for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
                if (x + 0.5 >= x0 && x + 0.5 <= x1 && y + 0.5 >= y0 && y + 0.5 <= y1) casas.push([x, y]);
            }
        }
        if (casas.length === 0) casas.push([Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2)]);
        casas.forEach(([x, y]) => { if (dentro(x, y, lado)) marcas[chaveCasa(x, y)] = marca; });
    });
    if (Object.keys(marcas).length === 0) throw new Error('A IA não encontrou estruturas nesta imagem. Você pode pintar à mão.');
    return marcas;
}
