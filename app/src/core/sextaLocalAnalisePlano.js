// ==========================================
// ⚖️ SEXTA-FEIRA LOCAL (pedidos de análise) — lógica pura e sem imports: "qual minha técnica mais forte?", "compara X com Y", "avalia X",
// "me dá uma dica", "meus atributos"... viram um plano. core/sextaLocal.js chama antes de mandar para a IA; quem responde é
// core/sextaLocalAnalise.js.
// ==========================================
const CRITERIOS = [['barato', /^(?:mais barat[oa]s?|menor custo|que gastam? menos|menos car[oa]s?)$/], ['caro', /^(?:mais car[oa]s?|maior custo|que gastam? mais)$/], ['alcance', /^(?:maior alcance|mais alcance|mais long[oa]s?|de longe)$/], ['area', /^(?:maior area|mais area)$/], ['fraco', /^(?:mais frac[oa]s?|menor dano)$/], ['forte', /^(?:mais (?:forte|poderos[oa]|pesad[oa])s?|maior dano|mais dano)$/]];

// `achar(nome)`: o item da ficha com esse nome ({ campo, item }) ou null (core/sextaLocal.js > acharItemPorNome).
export function planoDeAnalise(t, { ficha, achar }) {
    if (!ficha) return null;
    let m = /^(?:(?:qual|quais)(?: e| sao| foi)? )?(?:a |o |as |os )?(?:minhas? |meus? )(tecnica|magia|poder|habilidade|golpe|ataque|arma)(?:e?s)? (?:e |sao |com |de |tem )*(?:a |o |as |os )?(.+)$/.exec(t);
    if (m) {
        const inteiro = CRITERIOS.find(([, re]) => re.test(m[2]));
        const de = inteiro ? null : /^(.+) (?:de|da|do) (.+)$/.exec(m[2]); // "a mais forte de fogo"
        const c = inteiro || (de && CRITERIOS.find(([, re]) => re.test(de[1])));
        if (c) return { id: 'ranking', args: { oque: m[1], criterio: c[0], ...(de ? { elemento: de[2] } : {}) } };
    }
    m = /^(?:qual(?: e)? )?(?:a |o )?(?:minha |meu )?melhor (tecnica|magia|poder|habilidade|golpe|ataque|arma)$|^(?:qual(?: e)? )?(?:a |o )?(?:minha |meu )(tecnica|magia|poder|habilidade|golpe|ataque|arma) (?:e )?(?:a |o )?melhor$/.exec(t);
    if (m) return { id: 'ranking', soSemIA: true, args: { oque: m[1] || m[2], criterio: 'forte' } };
    m = /^(?:compar[ae]r?|diferenca entre|qual (?:e )?(?:a |o )?(?:melhor|mais forte|mais barat[oa])(?: entre)?|(?:o que|qual) (?:e )?melhor(?: entre)?) (.+)$/.exec(t) || /^(.+ ou .+)$/.exec(t);
    if (m) {
        for (const sep of [' com ', ' contra ', ' versus ', ' vs ', ' ou ', ' e ']) {
            for (let i = m[1].indexOf(sep); i > 0; i = m[1].indexOf(sep, i + 1)) {
                const [a, b] = [m[1].slice(0, i), m[1].slice(i + sep.length)].map(x => achar(x.trim().replace(/^(?:o|a|os|as|minha|meu) /, '')));
                if (a && b && a.item !== b.item) return { id: 'comparar', soSemIA: true, args: { a: a.item.nome, b: b.item.nome } };
            }
        }
    }
    m = /^(?:avali[ae]r?|analis[ae]r?|(?:o que )?(?:voce |vc )?acha(?: d[aeo])?|(?:de )?(?:a )?(?:sua )?opiniao sobre) (.+)$/.exec(t) || /^(.+?) (?:esta|ta|e) (?:muito |bem )?(?:equilibrad[oa]|balancead[oa]|fortes?|frac[oa]|desbalancead[oa]|apelao|apelona|boa|bom)$/.exec(t) || /^(?:esta|ta) (?:equilibrad[oa]|balancead[oa]) (.+)$/.exec(t);
    if (m) { const x = achar(m[1].replace(/^(?:o|a|minha|meu|da|do|de) /, '').replace(/^(?:minha|meu) /, '')); if (x) return { id: 'avaliar', soSemIA: true, args: { item: x.item.nome } }; }
    if (/^(?:o que (?:eu )?(?:faco|devo fazer|posso fazer(?= )|uso|devo usar)(?: agora| (?:n?ess[ea]|neste) turno| na minha vez| nessa situacao)?|(?:me )?(?:da|de|manda) uma (?:dica|sugestao|ideia)(?: (?:de combate|tatica|para o turno|pra agora))?|(?:uma )?dica|qual (?:e )?(?:a |minha )?(?:melhor )?(?:jogada|estrategia|tatica|acao)(?: agora)?|(?:me )?sugere uma (?:jogada|acao|tatica))$/.test(t)) return { id: 'dica', soSemIA: true, args: {} };
    m = /^(?:quant[oa]s?(?: pontos)?(?: de)?|qual(?: e)?|mostra|ver)? ?(?:o |a )?(?:minha |meu |de )?(forca|destreza|constituicao|inteligencia|sabedoria|carisma|stamina)(?: (?:eu )?tenho| atual| total)?$/.exec(t);
    if (m && /^(?:quant|qual|mostra|ver)|minha|meu|tenho/.test(t)) return { id: 'atributos', args: { atributo: m[1] } };
    if (/^(?:(?:quais (?:sao )?|mostra |ver |como (?:estao|tao) )?(?:os )?meus atributos|atributos)$/.test(t)) return { id: 'atributos', args: {} };
    m = /^(?:quais (?:sao )?|como (?:estao|tao) |le |leia |lista |listar )?(?:os )?meus (dominios|pactos|seres selados)$/.exec(t) || /^quais (dominios|pactos|seres selados) (?:eu )?(?:tenho|possuo)$/.exec(t);
    return m ? { id: m[1] === 'dominios' ? 'dominios' : 'pactos', args: {} } : null;
}
