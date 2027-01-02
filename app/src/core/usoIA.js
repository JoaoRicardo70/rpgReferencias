// ==========================================
// 🧠 USO DA IA — lógica pura: o que a pessoa diz sobre a IA e a cota ("para de usar a IA", "quanto de IA eu gastei?", "tente novamente").
// Os números e a pausa ficam em services/cotaIA.js.
// ==========================================
import { simplificar } from './sextaLocal.js';

// "em 2 min", "às 05:00", "amanhã às 05:00"
export function quandoVolta(ate, agora = Date.now()) {
    const falta = Number(ate) - agora;
    if (!(falta > 0)) return 'agora';
    if (falta < 55 * 60000) return `em ${Math.max(1, Math.ceil(falta / 60000))} min`;
    const d = new Date(Number(ate));
    const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return d.toDateString() === new Date(agora).toDateString() ? `às ${hora}` : `amanhã às ${hora}`;
}

const limpo = (t) => simplificar(t).replace(/[^a-z0-9 -]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:ok|ta|tá|certo|beleza|blz|entao) /, '').replace(/\b(?:denovo|dnv)\b/g, 'de novo').replace(/^(?:(?:ei|oi|ok) )?(?:sexta(?:[ -]?feira)?|bb(?:[ -]?chan)?) /, '').replace(/(?: (?:sexta(?:[ -]?feira)?|por favor|pfv|pf|ai|entao|agora|k{2,}|(?:ha|rs)+|chefe|vai))+$/, '').trim();

// "tente novamente kkk": vale como o botão ↻ (só depois de uma resposta que falhou).
export const pedeDeNovo = (texto) => /^(?:(?:pode )?(?:tent[ae]r?|responde|responda|refaz|refaca|repete|repita|faz|manda|vai) )?(?:de novo|novamente|outra vez|mais uma vez)$|^(?:pode )?(?:tent[ae]r?|refaz|refaca) (?:isso|a pergunta|a resposta)(?: (?:de novo|novamente))?$/.test(limpo(texto));

const IA = '(?:a |o )?(?:ia|api|gemini|cota|inteligencia artificial)';
const SEM_IA = new RegExp(`^(?:para|pare|parar) de (?:usar|gastar|chamar|cobrar) ${IA}$|^nao (?:usa|use|gasta|gaste|chama|chame) (?:mais )?${IA}(?: mais)?$|^(?:desliga|desligue|desativa|desative) (?:a |o )?(?:ia|api|gemini)$|^(?:(?:liga|ligue|ativa|ative|usa|use|entra no|fica no) )?(?:o )?(?:modo )?so local$|^(?:responde|responda|fica) (?:so )?sem (?:a )?ia$`);
const COM_IA = new RegExp(`^(?:volta|volte|pode(?: voltar)?) (?:a )?usar ${IA}(?: de novo)?$|^(?:usa|use) ${IA} de novo$|^(?:liga|ligue|ativa|ative) (?:a |o )?(?:ia|api|gemini)$|^(?:desliga|desligue|desativa|desative|sai do|saia do|tira) (?:o )?(?:modo )?so local$`);
// "quanto gastei de IA?", "qual o uso da api hoje": só palavras deste assunto, e uma delas tem de falar de gasto.
const DO_ASSUNTO = /^(?:quant[oa]s?|qual|quais|mostr[ae]|me|ver|de|d[ao]|a|o|n[ao]|e|foi|ja|eu|hoje|ia|api|gemini|cota|usos?|gastos?|pedidos?|usei|gastei|gastou|usou|usamos|gastamos|resta|falta|sobrou|sobra|tenho|ainda)$/;
const FALA_DE_GASTO = /\b(?:cota|falta|usos?|gastos?|pedidos?|usei|gastei|gastou|usou|usamos|gastamos|resta|sobrou|sobra)\b/;
const VOLTA = /^(?:quando|que horas|em quanto tempo) (?:(?:e que )?(?:a )?(?:cota|ia|api)(?: da ia| do gemini)? (?:volta|reseta|renova|libera)|volta (?:a )?(?:cota|ia|api))$|^(?:a )?(?:cota|ia)(?: da ia)? (?:ja )?voltou$|^(?:a )?minha cota$|^(?:minha |a )?cota (?:da ia|da api|do gemini)$/;

// → { soLocal: true | false } | { uso: true } | null
export function pedidoSobreIA(texto) {
    const t = limpo(texto);
    if (SEM_IA.test(t)) return { soLocal: true };
    if (COM_IA.test(t)) return { soLocal: false };
    return VOLTA.test(t) || (/^(?:quant|qual|quais|mostr|me mostr|ver )/.test(t) && /\b(?:ia|api|gemini|cota)\b/.test(t) && FALA_DE_GASTO.test(t) && t.split(' ').every(p => DO_ASSUNTO.test(p))) ? { uso: true } : null;
}

export function textoDoUso({ total, itens }, ate, { soLocal = false, agora = Date.now() } = {}) {
    const linhas = [total ? `🧠 Hoje, neste aparelho, saíram **${total}** ${total === 1 ? 'pedido' : 'pedidos'} para a IA:` : '🧠 Hoje, neste aparelho, não saiu nenhum pedido para a IA.', ...itens.map(i => `- ${i.rotulo}: ${i.n}`)];
    if (total) linhas.push('', 'Uma pergunta pode gastar mais de um pedido, quando eu preciso consultar a mesa para responder.');
    linhas.push('', ate ? `⏳ A cota desta chave acabou. Volta ${quandoVolta(ate, agora)}.` : soLocal ? '⚡ O Só local está ligado: a conversa não gasta nada.' : '✅ Que eu saiba, ainda há cota nesta chave.');
    if (ate) linhas.push('Mudou de chave ou de plano? Diga "volta a usar a IA" que eu tento de novo.');
    return linhas.join('\n');
}
