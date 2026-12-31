// ==========================================
// ⚡ MULTIPLICADOR DOS PODERES VIRA PODER DIRETO — lógica pura, sem imports.
// Regra da mesa: não existe mais multiplicador de Status, Vida, Energia nem Dano nos Poderes do Grimório (ficha.poderes).
// Todo efeito desses com propriedade de multiplicador (mbase, mgeral, mformas, mabs, munico) vale como Poder direto
// do MESMO tipo (core/poder.js > getPoderDiretoMultiplier) e deixa de multiplicar o Status (core/attributes.js > getBuffs).
// Dentro de um mesmo Poder, para cada tipo fica SÓ O MAIOR: o maior multiplicador convertido contra o Poder direto que
// o Poder já tinha daquele tipo (Fênix Negra: Poder x40 Absoluto e Status x50 Absoluto = Poder x50 Absoluto).
// O único multiplicador de dano que sobra é o do Crítico (mult_critico), que nem passa por aqui.
// O que NÃO muda: bônus fixos (propriedade base), Itens, Pactos, Classe e Relíquias.
// ==========================================

export const PROPRIEDADES_MULTIPLICADOR = ['mbase', 'mgeral', 'mformas', 'mabs', 'munico'];

// Alvos que deixam de ser multiplicados e viram Poder direto.
export const ATRIBUTOS_QUE_VIRAM_PODER = [
    'forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaesp', 'carisma', 'stamina', 'constituicao',
    'vida', 'mana', 'aura', 'chakra', 'corpo',
    'todos_status', 'todas_energias', 'status', 'geral', 'dano',
];
const ALVOS = new Set(ATRIBUTOS_QUE_VIRAM_PODER);
const MULTS = new Set(PROPRIEDADES_MULTIPLICADOR);

const minusculo = (v) => String(v == null ? '' : v).trim().toLowerCase();

// O efeito é um multiplicador de Status/Vida/Energia/Dano que vira Poder direto?
export function viraPoderDireto(e) {
    return !!e && typeof e === 'object' && MULTS.has(minusculo(e.propriedade)) && ALVOS.has(minusculo(e.atributo));
}

// A lista sem esses multiplicadores (o que o Poder ainda faz no Status). Devolve a mesma lista se não tinha nenhum.
export function semMultiplicadoresDePoder(efeitos) {
    if (!Array.isArray(efeitos)) return efeitos;
    return efeitos.some(viraPoderDireto) ? efeitos.filter(e => !viraPoderDireto(e)) : efeitos;
}

// Quanto um conjunto de valores do mesmo tipo vale de verdade, para comparar "o maior".
// munico: os valores se multiplicam. Os outros: os fatores se somam e valor abaixo de 1 (ou marcado bonus) é bônus (0,5 = x1,5).
function quantoVale(prop, entradas) {
    if (entradas.length === 0) return 0;
    if (prop === 'munico') return entradas.reduce((t, x) => t * x.valor, 1);
    let fator = 0, bonus = 0;
    entradas.forEach(x => { if (x.bonus) bonus += x.valor; else fator += x.valor; });
    return (fator || 1) + bonus;
}

// Recebe TODOS os efeitos que valem agora num mesmo Poder (ativos, passivos e da Forma ativa, já filtrados pelo "quando")
// e devolve as entradas de Poder direto: [{ propriedade, valor, bonus, convertido, atributo, nome }].
// Poder direto antigo continua igual quando nenhum multiplicador convertido o supera.
// 🔀 Fusão (core/fusao.js): o item da Fusão guarda os efeitos de cada origem com `origemFusao`. "Só o maior" vale DENTRO de
// cada origem; entre as origens os valores seguem a regra de sempre (somam no mesmo tipo, Único multiplica).
export function entradasDePoderDireto(efeitos) {
    const lista = Array.isArray(efeitos) ? efeitos : [];
    const porOrigem = new Map();
    lista.forEach(e => {
        const chave = e && typeof e === 'object' && e.origemFusao != null ? String(e.origemFusao) : '';
        if (!porOrigem.has(chave)) porOrigem.set(chave, []);
        porOrigem.get(chave).push(e);
    });
    if (porOrigem.size > 1) return [...porOrigem.values()].flatMap(entradasDeUmaOrigem);
    return entradasDeUmaOrigem(lista);
}

function entradasDeUmaOrigem(lista) {
    const saida = [];
    PROPRIEDADES_MULTIPLICADOR.forEach(prop => {
        const diretos = [];
        let melhor = null;
        lista.forEach(e => {
            if (!e || typeof e !== 'object' || minusculo(e.propriedade) !== prop) return;
            const valor = parseFloat(e.valor);
            // Igual ao Poder direto de sempre: munico só com valor > 0; nos outros, zero e negativo entram como bônus.
            if (!Number.isFinite(valor) || (prop === 'munico' && valor <= 0)) return;
            const entrada = { propriedade: prop, valor, bonus: prop !== 'munico' && (valor < 1 || !!e.bonus), atributo: minusculo(e.atributo), nome: e.nome || '', efeito: e };
            if (minusculo(e.atributo) === 'poder_direto') diretos.push({ ...entrada, convertido: false });
            else if (viraPoderDireto(e)) {
                const conv = { ...entrada, convertido: true };
                if (!melhor || quantoVale(prop, [conv]) > quantoVale(prop, [melhor])) melhor = conv;
            }
        });
        // Sem Poder direto daquele tipo, o convertido fica (mesmo uma penalidade forte, como -2 = x-1).
        if (melhor && (diretos.length === 0 || quantoVale(prop, [melhor]) > quantoVale(prop, diretos))) saida.push(melhor);
        else saida.push(...diretos);
    });
    return saida;
}

// Quanto valem juntos efeitos de Poder direto (e convertidos) de UM tipo, pela mesma regra do motor: só o maior dentro de cada
// origem da Fusão, e entre as origens soma (Único multiplica). Usado pela conta da Fusão (core/fusaoConta.js). Sem nada: 1.
export function fatorDePoderDireto(efeitos) {
    const entradas = entradasDePoderDireto(efeitos);
    if (entradas.length === 0) return 1;
    return quantoVale(entradas[0].propriedade, entradas);
}

// Conversão de um Poder salvo (pacotes gerados do documento): troca os multiplicadores por Poder direto com a mesma regra,
// lista a lista (efeitos e efeitosPassivos de forma separada, já que um só vale com o Poder ligado). Não muta.
// Efeito com "quando" fica como está (o motor decide na hora, com a condição) e não entra na escolha do maior.
const ehMultDePoder = (e) => !!e && typeof e === 'object' && (viraPoderDireto(e) || (minusculo(e.atributo) === 'poder_direto' && MULTS.has(minusculo(e.propriedade))));
const temQuando = (e) => !!(e && e.quando && e.quando !== 'sempre');
export function converterListaParaPoderDireto(efeitos) {
    if (!Array.isArray(efeitos) || !efeitos.some(e => viraPoderDireto(e) && !temQuando(e))) return efeitos;
    const naConta = efeitos.filter(e => ehMultDePoder(e) && !temQuando(e));
    const resto = efeitos.filter(e => !naConta.includes(e));
    const novos = entradasDePoderDireto(naConta).map(x => {
        if (!x.convertido) return x.efeito; // Poder direto que já existia: o próprio efeito, sem mexer.
        const { atributo, ...semAtributo } = x.efeito;
        // Nome: os de todos os multiplicadores daquele tipo (e da mesma origem da Fusão) que viraram este ("Inteligência, Sabedoria → Poder").
        const mesmaOrigem = (e) => String(e.origemFusao ?? '') === String(x.efeito.origemFusao ?? '');
        const nomes = [...new Set(naConta.filter(e => viraPoderDireto(e) && minusculo(e.propriedade) === x.propriedade && mesmaOrigem(e)).map(e => String(e.nome || '').trim()).filter(Boolean))];
        const nome = nomes.length ? `${nomes.join(', ')} → Poder`.slice(0, 80) : (x.efeito.nome || '');
        return { ...semAtributo, nome, atributo: 'poder_direto', propriedade: x.propriedade, valor: x.valor };
    });
    return [...novos, ...resto];
}
