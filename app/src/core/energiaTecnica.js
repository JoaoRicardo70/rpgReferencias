// ==========================================
// ⇄ ENERGIA DAS TÉCNICAS ELEMENTAIS — lógica pura.
//
// Regra da mesa: toda Técnica de elemento (Básicos, Avançados, Primordiais, Absolutos e as versões Verdadeiras) é
// FLEXÍVEL: quem conjura escolhe, na hora, se paga com Mana, Aura ou Chakra. Kekkei Genkai e Kekkei
// Touta são FIXAS: pagam sempre com a energia gravada nelas. Astrais (Pontos Vitais/Mortais), Truques e técnicas Livres
// continuam como são. As outras categorias (Ciclo, Ki, Nen, Respiração...) são flexíveis só se gravadas como 'flexivel';
// senão seguem como sempre: a energia gravada, que o Ataque e o atalho do Mapa ainda podem trocar.
//
// Gravação: na técnica flexível, `energiaCombustao` fica 'flexivel' (a marca) e a última escolha vai em `energiaEscolhida`.
// Na fixa, `energiaCombustao` é a energia. Antes, 'flexivel' chegava ao golpe como energia e não cobrava nada.
// ==========================================
import { faixaCustoDoElemento } from './custoPadrao.js';

export const ENERGIAS_FLEXIVEIS = ['mana', 'aura', 'chakra'];
// Escolhas que o golpe aceita numa técnica flexível (as de sempre do Ataque e do atalho do Mapa).
const ESCOLHAS_ACEITAS = ['mana', 'aura', 'chakra', 'corpo', 'livre'];
export const ROTULO_ENERGIA_TECNICA = {
    mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo', pontosVitais: 'Pts. Vitais', pontosMortais: 'Pts. Mortais',
    livre: 'Livre', flexivel: 'Flexível',
};

const CATEGORIAS_FLEXIVEIS = new Set(['basicos', 'basicos_verdadeiros', 'avancados', 'avancados_verdadeiros', 'primordiais',
    'primordiais_verdadeiros', 'absolutos']);
const CATEGORIAS_FIXAS = new Set(['kekkei_genkai', 'kekkei_touta']);

const idDaCategoria = (elemento) => (faixaCustoDoElemento(elemento) || {}).id || '';

// O elemento é de categoria flexível por regra (o formulário só oferece "Flexível" nele)?
export function categoriaFlexivel(elemento) {
    return CATEGORIAS_FLEXIVEIS.has(idDaCategoria(elemento));
}

// O elemento é Kekkei Genkai / Kekkei Touta (energia fixa, sem "Flexível")?
export function categoriaFixa(elemento) {
    return CATEGORIAS_FIXAS.has(idDaCategoria(elemento));
}

// A técnica é Kekkei (energia fixa: nem o Ataque nem o Mapa trocam)?
export function tecnicaEhFixa(t) {
    return !!t && typeof t === 'object' && t.energiaCombustao !== 'livre' && categoriaFixa(t.elemento);
}

// A técnica deixa escolher a energia na hora?
export function tecnicaEhFlexivel(t) {
    if (!t || typeof t !== 'object') return false;
    if (t.energiaCombustao === 'livre') return false;
    const cat = idDaCategoria(t.elemento);
    if (CATEGORIAS_FIXAS.has(cat)) return false;
    if (CATEGORIAS_FLEXIVEIS.has(cat)) return true;
    return t.energiaCombustao === 'flexivel';
}

// Primeira energia flexível que a ficha tem (Mana, depois Aura, depois Chakra); 'mana' se não tiver nenhuma.
export function energiaPadraoDaFicha(ficha) {
    return ENERGIAS_FLEXIVEIS.find(e => ficha && ficha[e]) || 'mana';
}

// Energia que paga a técnica neste golpe. `escolha` = a do Ataque/atalho (skillCfg), quando houver.
export function energiaDaTecnica(ficha, t, escolha) {
    if (!t || typeof t !== 'object') return 'mana';
    // Livre: a escolha explícita do golpe ainda vale (o seletor do Ataque sempre deixou voltar para Mana/Aura/Chakra).
    if (t.energiaCombustao === 'livre') return escolha && escolha !== 'flexivel' ? escolha : 'livre';
    if (tecnicaEhFlexivel(t)) {
        if (ESCOLHAS_ACEITAS.includes(escolha)) return escolha;
        if (ESCOLHAS_ACEITAS.includes(t.energiaEscolhida)) return t.energiaEscolhida;
        if (ESCOLHAS_ACEITAS.includes(t.energiaCombustao)) return t.energiaCombustao;
        return energiaPadraoDaFicha(ficha);
    }
    // Demais categorias: a escolha do golpe vale, como sempre valeu. Kekkei: só a energia gravada.
    if (!tecnicaEhFixa(t) && escolha && escolha !== 'flexivel') return escolha;
    if (t.energiaCombustao && t.energiaCombustao !== 'flexivel') return t.energiaCombustao;
    // Kekkei gravada como 'flexivel' (ainda não acertada): a mesma energia que a normalização gravaria (Mana/Aura/Chakra, senão Chakra).
    if (tecnicaEhFixa(t)) return ENERGIAS_FLEXIVEIS.includes(t.energiaEscolhida) ? t.energiaEscolhida : 'chakra';
    if (ESCOLHAS_ACEITAS.includes(t.energiaEscolhida)) return t.energiaEscolhida;
    return energiaPadraoDaFicha(ficha);
}

// Grava a escolha de energia na técnica (muta: rascunho Immer ou cópia). Flexível: vai para `energiaEscolhida` e a marca fica.
// Kekkei (fixa): não muda. Demais: troca a energia gravada, como sempre. Devolve true se gravou.
export function gravarEnergiaNaTecnica(t, energia) {
    if (!t || typeof t !== 'object' || !energia || energia === 'flexivel') return false;
    if (tecnicaEhFixa(t)) return false;
    if (!tecnicaEhFlexivel(t)) { t.energiaCombustao = energia; return true; }
    if (!ESCOLHAS_ACEITAS.includes(energia)) return false;
    if (t.energiaCombustao !== 'flexivel') {
        // Gravada antes como fixa (ex.: 'mana'): vira flexível.
        t.energiaCombustao = 'flexivel';
    }
    t.energiaEscolhida = energia;
    return true;
}

// Valor de `energiaCombustao` que a técnica deve ter gravado pela regra (para o formulário, a Sexta e o importador):
// categoria flexível → 'flexivel'; Kekkei gravada como 'flexivel' → Chakra (a energia da aba dos Kekkei); o resto fica como está.
export function energiaGravadaPelaRegra(elemento, energiaCombustao) {
    if (energiaCombustao === 'livre') return 'livre';
    if (categoriaFlexivel(elemento)) return 'flexivel';
    if (categoriaFixa(elemento) && (!energiaCombustao || energiaCombustao === 'flexivel')) return 'chakra';
    return energiaCombustao || 'flexivel';
}

// Aplica a regra num objeto de técnica novo (Sexta-Feira, importador): a energia pedida numa categoria flexível vira a escolha
// (`energiaEscolhida`), em vez de se perder. Muta e devolve o objeto.
export function aplicarRegraDeEnergia(objeto) {
    if (!objeto || typeof objeto !== 'object') return objeto;
    const pedida = objeto.energiaCombustao;
    objeto.energiaCombustao = energiaGravadaPelaRegra(objeto.elemento, pedida);
    if (objeto.energiaCombustao === 'flexivel' && ENERGIAS_FLEXIVEIS.includes(pedida)) objeto.energiaEscolhida = pedida;
    return objeto;
}

// Acerta as técnicas gravadas fora da regra (muta a lista). Flexível gravada como fixa → 'flexivel', guardando a energia de antes
// como `energiaEscolhida` (o golpe continua pagando com a mesma). Kekkei gravada como 'flexivel' → a última escolha ou a padrão.
// Devolve quantas mudaram.
export function normalizarEnergiasDasTecnicas(ficha) {
    const lista = ficha && Array.isArray(ficha.ataquesElementais) ? ficha.ataquesElementais : [];
    let mudou = 0;
    lista.forEach((t) => {
        if (!t || typeof t !== 'object' || t.energiaCombustao === 'livre') return;
        // Sem energia gravada não precisa mudar: o golpe já resolve pela regra (evita gravar a ficha à toa).
        if (categoriaFlexivel(t.elemento) && t.energiaCombustao && t.energiaCombustao !== 'flexivel') {
            if (ESCOLHAS_ACEITAS.includes(t.energiaCombustao) && !ESCOLHAS_ACEITAS.includes(t.energiaEscolhida)) t.energiaEscolhida = t.energiaCombustao;
            t.energiaCombustao = 'flexivel';
            mudou++;
        } else if (categoriaFixa(t.elemento) && t.energiaCombustao === 'flexivel') {
            t.energiaCombustao = ENERGIAS_FLEXIVEIS.includes(t.energiaEscolhida) ? t.energiaEscolhida : 'chakra';
            mudou++;
        }
    });
    return mudou;
}

// Energias que o seletor oferece para a técnica: flexível = Mana/Aura/Chakra/Livre (o Livre de sempre do Ataque); Kekkei = só a
// gravada; demais = Mana/Aura/Chakra/Livre. A energia atual entra se não estiver na lista (ex.: Corpo, Pts. Vitais).
export function opcoesEnergiaDaTecnica(ficha, t, escolha) {
    const atual = energiaDaTecnica(ficha, t, escolha);
    if (tecnicaEhFixa(t)) return [atual];
    const base = [...ENERGIAS_FLEXIVEIS, 'livre'];
    return base.includes(atual) ? base : [...base, atual];
}

// Quantas técnicas da ficha estão gravadas fora da regra (sem mudar nada).
export function contarEnergiasForaDaRegra(ficha) {
    const lista = ficha && Array.isArray(ficha.ataquesElementais) ? ficha.ataquesElementais : [];
    return normalizarEnergiasDasTecnicas({ ...ficha, ataquesElementais: lista.map(t => (t && typeof t === 'object' ? { ...t } : t)) });
}

// Texto curto para chips e cartões: "⇄ Mana" (flexível, escolha atual), "🔒 Chakra" (Kekkei) ou só a energia (demais).
export function textoEnergiaDaTecnica(ficha, t) {
    const e = energiaDaTecnica(ficha, t);
    const rotulo = ROTULO_ENERGIA_TECNICA[e] || e;
    if (tecnicaEhFlexivel(t)) return `⇄ ${rotulo}`;
    return tecnicaEhFixa(t) ? `🔒 ${rotulo}` : rotulo;
}
