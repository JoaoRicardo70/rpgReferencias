// ==========================================
// DOMÍNIOS ELEMENTAIS (página 3 da Ficha, ficha.dominios) — leitura pura pra alimentar incentivos
// mecânicos ligados a Técnicas Elementais (poderes com vertente === 'Elemental'). Cada entrada de
// ficha.dominios[nome] = { nivel: 1-10, categoria } já existe e é editada na Hierarquia de
// Domínios; este módulo só LÊ o nível (nunca escreve) e transforma isso em números que
// core/fadiga.js e o disparo de ataque (PoderesFormContext.jsx > dispararAtaque) consomem.
// ==========================================

import { pisoDominioElemental } from './vertentes.js';
import { bonusDominioDosEfeitos } from './dominioDosEfeitos.js';

const NIVEL_MAX_DOMINIO = 10;

// 🔑 O nome do Domínio vira CHAVE de ficha.dominios, e o Firebase não aceita "/ . # $ [ ]" em chaves: a barra
// vira uma pasta a mais (o Domínio "Truques Arcanos/Negros" sumia ao recarregar) e os outros recusam o salvamento.
// Esses caracteres trocam por sósias visuais (na tela parecem iguais); a comparação de nomes desfaz a troca.
const SOSIAS_CHAVE = { '/': '\u2215', '.': '\u2024', '#': '\uFF03', '$': '\uFF04', '[': '\uFF3B', ']': '\uFF3D' };
const ORIGINAL_DO_SOSIA = Object.fromEntries(Object.entries(SOSIAS_CHAVE).map(([a, b]) => [b, a]));
export function chaveDominio(nome) {
    return String(nome || '').trim().replace(/[/.#$[\]]/g, c => SOSIAS_CHAVE[c]);
}
// Nome para exibir/comparar: desfaz as sósias de chaveDominio.
export function nomeDoDominio(chave) {
    return String(chave || '').replace(/[\u2215\u2024\uFF03\uFF04\uFF3B\uFF3D]/g, c => ORIGINAL_DO_SOSIA[c]);
}

// Chaves antigas de ficha.dominios que são "gavetas" de categoria (resíduo da estrutura velha), nunca Domínios.
const GAVETAS_LEGADAS = new Set(['elementais', 'elementos', 'mana', 'chakra', 'aura', 'astral', 'primordiais', 'marciais', 'armas', 'cura', 'summons']);
const ehDominio = (v) => !!v && typeof v === 'object' && 'nivel' in v;
// Quando a versão consertada e uma já existente coincidem, fica a de nível maior (ninguém perde nível).
const maiorNivel = (a, b) => (ehDominio(a) && (parseFloat(a.nivel) || 0) >= (parseFloat(b.nivel) || 0) ? a : b);

// 🩹 Conserta Domínios que foram salvos com "/" no nome e voltaram do Firebase aninhados
// ({ "Truques Arcanos": { "Negros": { nivel } } }): vira um Domínio só ("Truques Arcanos∕Negros").
// Também passa para a chave segura um Domínio plano que ainda tenha "/ . # $ [ ]" na chave (backup antigo).
// Puro: devolve { dominios, mudou }. Não mexe nas gavetas legadas nem em Domínios já com chave segura.
export function consertarDominiosAninhados(dominios) {
    if (!dominios || typeof dominios !== 'object') return { dominios, mudou: false };
    const saida = { ...dominios };
    let mudou = false;
    const achatar = (prefixo, obj, achados) => {
        Object.entries(obj).forEach(([k, v]) => {
            if (!v || typeof v !== 'object') return;
            const caminho = `${prefixo}/${k}`;
            if (ehDominio(v)) achados.push([chaveDominio(caminho), v]);
            else achatar(caminho, v, achados);
        });
    };
    Object.entries(dominios).forEach(([k, v]) => {
        if (GAVETAS_LEGADAS.has(String(k).trim().toLowerCase()) || !v || typeof v !== 'object') return;
        // Domínio plano com caractere proibido na chave (ex.: backup local antigo): muda para a chave segura.
        if (ehDominio(v)) {
            const segura = chaveDominio(k);
            if (segura !== k) {
                saida[segura] = maiorNivel(saida[segura], v);
                delete saida[k];
                mudou = true;
            }
            return;
        }
        const achados = [];
        achatar(k, v, achados);
        if (achados.length === 0) return;
        achados.forEach(([chave, dados]) => { saida[chave] = maiorNivel(saida[chave], dados); });
        delete saida[k];
        mudou = true;
    });
    return { dominios: saida, mudou };
}

// Normaliza pra comparação: minúsculas, sem acento — a lista de Elementos das Técnicas
// (PoderesSubComponents.jsx) e a Lore de Domínios (Marcados.jsx > PREDEFINIDOS_LORE) já usam a
// mesma grafia na maioria dos nomes, mas isso protege contra pequenas divergências de acentuação
// (ex.: alguém digitando "Água" na Lore livre vs "Agua" no dropdown fixo de elemento).
// Remove marcas diacríticas (acentos) caractere a caractere pelo código Unicode (faixa dos
// "Combining Diacritical Marks", 0x0300-0x036F) depois de decompor a string com normalize('NFD') —
// evita embutir os próprios caracteres de acento como literais no código-fonte.
function normalizarNome(nome) {
    const decomposto = nomeDoDominio(nome).trim().toLowerCase().normalize('NFD');
    let resultado = '';
    for (let i = 0; i < decomposto.length; i++) {
        const codigo = decomposto.charCodeAt(i);
        if (codigo < 0x0300 || codigo > 0x036f) resultado += decomposto[i];
    }
    return resultado;
}

// Nível bruto (0-10, clampado) do Domínio cujo nome bate com `nomeDominio` (comparação
// normalizada — case/acento-insensível) — 0 se o personagem nunca registrou esse Domínio na
// Hierarquia (página 3).
//
// ⚠️ ficha.dominios em fichaPadrao (useStore.js) nasce com um resíduo de uma estrutura antiga —
// chaves tipo "mana"/"chakra"/"aura"/"astral"/"marciais"/"armas"/"cura"/"summons"/"elementos"/
// "elementais" mapeadas pra OBJETOS VAZIOS ({}), não Domínios de verdade (que sempre têm .nivel
// definido). Ignoramos qualquer chave sem .nivel pra nunca deixar esse resíduo "roubar" a busca
// de um Domínio real que o jogador tenha criado com um nome parecido.
// 🌪️ O elemento oficial de um nível Elemental da Hierarquia (Poder/Infinity/Singularidade) nunca fica abaixo do piso do nível
// (core/vertentes.js > pisoDominioElemental): vale o maior entre o treinado e o piso. Em cima disso entram os níveis dos efeitos
// `dominio_elemental` que valem agora (Forma ligada...), até o teto.
export function getNivelDominio(ficha, nomeDominio) {
    if (!ficha || !nomeDominio) return 0;
    const base = getNivelDominioSemEfeitos(ficha, nomeDominio);
    // O bônus de Raio também vale em Raio Verdadeiro, mas só para quem já domina a forma Verdadeira: não a cria do zero.
    if (base === 0 && /\sverdadeir[oa]$/i.test(nomeDoDominio(nomeDominio).trim())) return 0;
    return Math.min(NIVEL_MAX_DOMINIO, base + bonusDominioDosEfeitos(ficha, nomeDominio));
}

// Treinado ou piso da Hierarquia, sem os efeitos.
export function getNivelDominioSemEfeitos(ficha, nomeDominio) {
    if (!ficha || !nomeDominio) return 0;
    return Math.min(NIVEL_MAX_DOMINIO, Math.max(getNivelDominioTreinado(ficha, nomeDominio), pisoDominioElemental(ficha, nomeDominio)));
}

// Só o nível treinado em ficha.dominios (sem o piso da Hierarquia).
export function getNivelDominioTreinado(ficha, nomeDominio) {
    if (!ficha || !ficha.dominios || !nomeDominio) return 0;
    const alvo = normalizarNome(nomeDominio);
    const chave = Object.keys(ficha.dominios).find(k => {
        if (normalizarNome(k) !== alvo) return false;
        const entrada = ficha.dominios[k];
        return entrada && typeof entrada === 'object' && 'nivel' in entrada;
    });
    if (!chave) return 0;
    const nivel = parseFloat(ficha.dominios[chave]?.nivel);
    return isNaN(nivel) ? 0 : Math.min(NIVEL_MAX_DOMINIO, Math.max(0, nivel));
}

// 0 (nível 0, Domínio nunca treinado) a 1 (nível 10, "Eterno") — fração de domínio sobre o
// elemento, usada como fator de desconto/escala em todos os incentivos abaixo.
export function getFracaoDominio(ficha, nomeDominio) {
    return getNivelDominio(ficha, nomeDominio) / NIVEL_MAX_DOMINIO;
}

// 🥋 Peso máximo (pontos percentuais de Fadiga, mesma escala de PESO_MAX_DINAMICO_PADRAO em
// core/fadiga.js) que um disparo em OVERCHARGE de uma Técnica Elemental gera no pior caso
// (Domínio nível 0) — cada ponto de nível desconta 10% desse peso; nível 10 zera por completo.
// Aplicado como um ganho INSTANTÂNEO (não contínuo por turno, como as Formas) direto em
// combate.fadigaExtra no momento do disparo — ver PoderesFormContext.jsx > dispararAtaque.
const PESO_OVERCHARGE_ELEMENTAL = 10;

export function calcularGanhoFadigaOvercharge(ficha, nomeElemento) {
    try {
        if (!nomeElemento) return 0;
        const fracao = getFracaoDominio(ficha, nomeElemento);
        return Math.max(0, PESO_OVERCHARGE_ELEMENTAL * (1 - fracao));
    } catch (e) { return 0; }
}

// 🔻 Multiplicador de custo do Overcharge: 2.0x (Domínio nível 0/1, igual ao comportamento
// original, sem nenhum Domínio treinado) até 1.2x (nível 10, "Eterno") — dominar o elemento
// barateia GRADUALMENTE o preço de sobrecarregá-lo, em vez do salto fixo de sempre 2x.
const MULT_OVERCHARGE_SEM_DOMINIO = 2.0;
const MULT_OVERCHARGE_DOMINIO_MAX = 1.2;

export function calcularMultiplicadorOvercharge(ficha, nomeElemento) {
    const fracao = getFracaoDominio(ficha, nomeElemento);
    return MULT_OVERCHARGE_SEM_DOMINIO - fracao * (MULT_OVERCHARGE_SEM_DOMINIO - MULT_OVERCHARGE_DOMINIO_MAX);
}

// 🛡️ RESISTÊNCIA ELEMENTAL — fração de resistência (0-1) a aplicar por causa do ÚLTIMO golpe
// recebido (ficha.combate.ultimoElementoRecebido, setado pelo Dano Rápido do Mestre — ver
// MapaFormContext.jsx > aplicarDanoRapido). Normalmente é só getFracaoDominio(ficha, elemento) —
// o próprio nível de Domínio do ALVO nesse elemento. Mas o Mestre pode OVERRIDAR esse nível na
// hora de aplicar o golpe (campo "Nível de Domínio" no Dano Rápido, guardado em
// ficha.combate.ultimoElementoRecebidoNivel) — útil pra NPCs/criaturas sem Domínio registrado na
// própria Ficha, ou pra simular uma resistência pontual diferente da que o personagem tem
// registrada na Hierarquia. Um override de 0 é válido e distinto de "sem override" (null/
// undefined/string vazia) — 0 explicitamente zera a resistência mesmo que o alvo tenha um
// Domínio real mais alto.
export function getFracaoResistenciaElemental(ficha) {
    const elemento = ficha?.combate?.ultimoElementoRecebido;
    if (!elemento) return 0;
    const override = ficha?.combate?.ultimoElementoRecebidoNivel;
    if (override !== undefined && override !== null && override !== '') {
        const nivel = parseFloat(override);
        if (!isNaN(nivel)) return Math.min(NIVEL_MAX_DOMINIO, Math.max(0, nivel)) / NIVEL_MAX_DOMINIO;
    }
    return getFracaoDominio(ficha, elemento);
}

// 🛡️⚔️ REDUÇÃO DE DANO ELEMENTAL — quanto o Domínio do DEFENSOR nesse elemento reduz o dano BRUTO
// recebido (não a Fadiga — isso é getFracaoResistenciaElemental acima). A vantagem só existe na
// medida em que o Domínio do defensor SUPERA o de quem golpeou: um golpe vindo de um Domínio
// IGUAL ou MAIOR atravessa a resistência por completo (0% de redução) — só quando o defensor
// domina o elemento MAIS que o atacante é que a redução realmente aparece, proporcional à
// diferença entre os dois. Ex.: defensor Domínio 8, atacante Domínio 3 -> vantagem de 5 em 10 ->
// metade da redução máxima. Defensor Domínio 5, atacante Domínio 7 -> vantagem negativa -> 0%
// (o atacante domina mais, a resistência do defensor não segura o golpe).
const REDUCAO_DANO_MAXIMA = 0.75; // teto: defensor no nível 10 contra um atacante sem Domínio nenhum (nível 0).

export function calcularReducaoDanoElemental(nivelDefensor, nivelAtacante) {
    const defensor = Math.min(NIVEL_MAX_DOMINIO, Math.max(0, parseFloat(nivelDefensor) || 0));
    const atacante = Math.min(NIVEL_MAX_DOMINIO, Math.max(0, parseFloat(nivelAtacante) || 0));
    const vantagem = Math.max(0, (defensor - atacante) / NIVEL_MAX_DOMINIO);
    return vantagem * REDUCAO_DANO_MAXIMA;
}

// ==========================================
// 🎚️ DOMÍNIO EM % (Grimório › Elementos, pedido do usuário)
//   O Domínio continua em níveis (0-10, página 3), mas o Grimório mostra cada um como uma % (nível × 10).
//   As magias do elemento SEGUEM essa %: a maestria delas é a % do Domínio, sem ajuste uma por uma.
//   O custo cai junto: custo × (1 − %). O Domínio Absoluto (nível 9+) continua com Custo ZERO.
// ==========================================
export const NIVEL_CUSTO_ZERO_DOMINIO = 9;

const limitarNivel = (nivel) => Math.min(NIVEL_MAX_DOMINIO, Math.max(0, parseFloat(nivel) || 0));
const duasCasas = (v) => Math.round(v * 100) / 100;

// Nível (0-10) → % (0-100).
export function pctDoNivelDominio(nivel) {
    return Math.round(limitarNivel(nivel) * (100 / NIVEL_MAX_DOMINIO));
}

// % do Domínio efetivo (treinado ou piso da Hierarquia, mais os efeitos) de um elemento.
export function getPctDominio(ficha, nomeDominio) {
    return pctDoNivelDominio(getNivelDominio(ficha, nomeDominio));
}

// Quanto do custo sobra com esse nível. Linear: 1 − nível/10 (nível 4 = 0,6; nível 8 = 0,2);
// do nível 9 em diante, 0 (Custo ZERO do Domínio Absoluto).
export function fatorCustoDominio(nivel) {
    const n = limitarNivel(nivel);
    if (n >= NIVEL_CUSTO_ZERO_DOMINIO) return 0;
    return duasCasas(1 - n / NIVEL_MAX_DOMINIO);
}

// Custo de uma magia do Grimório (ficha.ataquesElementais) com o desconto do Domínio do elemento dela.
// `inato`: elemento de nascença (Ressonância Inata) — já é livre, o Domínio não muda nada.
// Devolve { base, baseMax, custo, custoMax, fator, nivel, pct, inato, absoluto }.
export function custoMagiaComDominio(ficha, magia, inato = false) {
    const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.max(0, n) : 0; };
    const base = num(magia && magia.custoValor);
    const baseMax = Math.max(base, num(magia && magia.custoValorMax));
    const nivel = getNivelDominio(ficha, (magia && magia.elemento) || 'Neutro');
    const fator = inato ? 0 : fatorCustoDominio(nivel);
    return {
        base, baseMax, fator, nivel, pct: pctDoNivelDominio(nivel), inato: !!inato,
        absoluto: !inato && nivel >= NIVEL_CUSTO_ZERO_DOMINIO,
        custo: duasCasas(base * fator), custoMax: duasCasas(baseMax * fator)
    };
}

// ✏️ Muda o nível TREINADO de um Domínio (rascunho Immer da ficha). Acha a entrada pelo nome (sem acento/maiúscula);
// se não existir, cria com a `categoria` dada. Nível 0 apaga a entrada treinada (o piso da Hierarquia continua valendo).
// Devolve o nível gravado (0-10, inteiro).
export function definirNivelDominio(ficha, nomeDominio, nivel, categoria = 'elementos_basicos') {
    if (!ficha || !nomeDominio) return 0;
    const n = Math.round(limitarNivel(nivel));
    if (!ficha.dominios || typeof ficha.dominios !== 'object') ficha.dominios = {};
    const alvo = normalizarNome(nomeDominio);
    const chave = Object.keys(ficha.dominios).find(k => {
        const entrada = ficha.dominios[k];
        return normalizarNome(k) === alvo && entrada && typeof entrada === 'object' && 'nivel' in entrada;
    });
    if (n === 0) {
        if (chave) delete ficha.dominios[chave];
        return 0;
    }
    if (chave) ficha.dominios[chave].nivel = n;
    else ficha.dominios[chaveDominio(nomeDominio)] = { nivel: n, categoria: categoria || 'elementos_basicos' };
    return n;
}

// Capítulo do Grimório › Elementos → categoria da Hierarquia de Domínios (página 3), para quando o Mestre
// dá Domínio a um elemento que ainda não estava lá. Capítulo desconhecido (criado/extras): Elementos Básicos.
const CATEGORIA_DO_CAPITULO = {
    basicos: 'elementos_basicos', basicos_verdadeiros: 'elementos_basicos_verdadeiros',
    avancados: 'elementos_avancados', avancados_verdadeiros: 'elementos_avancados_verdadeiros',
    primordiais: 'primordiais', primordiais_verdadeiros: 'primordiais', absolutos: 'primordiais',
    astrais: 'astral', chakra: 'chakra', mana: 'mana', aura: 'aura', corpo: 'marciais', compostos: 'aura'
};
// O Neutro mora nas Artes Astrais na Lore da página 3 (senão apareceria em dois quadrantes).
export function categoriaDominioDoCapitulo(capitulo, elemento = '') {
    if (normalizarNome(elemento) === 'neutro') return 'astral';
    return Object.prototype.hasOwnProperty.call(CATEGORIA_DO_CAPITULO, capitulo) ? CATEGORIA_DO_CAPITULO[capitulo] : 'elementos_basicos';
}
