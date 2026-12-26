// ==========================================
// 🌀 MANIPULAÇÃO DE REALIDADE — lógica pura. Dois eixos, os dois marcados só pelo Mestre/Co-Mestre (ficha.hierarquia):
//   • Técnica (realidadeTecnica 0..4): o que a pessoa consegue reescrever (alcance e duração).
//   • Autoridade (realidadeAutoridade): quem prevalece quando duas manipulações se chocam.
//     Comum < Filho da Realidade < A Singularidade < Divindade. A Singularidade (Grau 0) já nasce com a autoridade dela.
//   Num choque decide a Autoridade; empatada, a Técnica; empatadas as duas, vai para a Disputa de Poder.
//   Também vale para as Leis da Cena (core/leisDaCena.js): quem tem mais Autoridade de Realidade que o autor da Lei não obedece.
// ==========================================
import { ehASingularidade } from './singularidadeAcesso.js';

export const TECNICAS_REALIDADE = [
    { nivel: 0, rotulo: 'Nenhuma', alcance: 'Não manipula a realidade.' },
    { nivel: 1, rotulo: 'Básica', alcance: 'Reescreve o próprio corpo e o que toca, por 1 turno.' },
    { nivel: 2, rotulo: 'Intermediária', alcance: 'Reescreve o que está ao redor e o que vê, por até 1 minuto (10 turnos).' },
    { nivel: 3, rotulo: 'Avançada', alcance: 'Reescreve a cena inteira enquanto sustentar.' },
    { nivel: 4, rotulo: 'Absoluta', alcance: 'Sem limite de alcance ou duração (o Mestre arbitra).' },
];

export const AUTORIDADES_REALIDADE = [
    { id: 'comum', nivel: 0, rotulo: 'Comum', dica: 'Obedece a qualquer manipulação da realidade.' },
    { id: 'filho', nivel: 1, rotulo: 'Filho da Realidade', dica: 'Nativo da própria realidade: manda sobre os comuns.' },
    { id: 'singularidade', nivel: 2, rotulo: 'A Singularidade', dica: 'Acima dos Filhos da Realidade; só a Divindade a supera.' },
    { id: 'divindade', nivel: 3, rotulo: 'Divindade', dica: 'A autoridade máxima sobre a realidade.' },
];
const POR_ID = Object.fromEntries(AUTORIDADES_REALIDADE.map(a => [a.id, a]));

export function tecnicaDeRealidade(ficha) {
    const n = Math.floor(Number(ficha?.hierarquia?.realidadeTecnica));
    return Number.isFinite(n) ? Math.max(0, Math.min(4, n)) : 0;
}

// Id da autoridade. Sem marcação: A Singularidade (Grau 0) tem a dela; o resto é Comum.
export function autoridadeDeRealidade(ficha) {
    const id = String(ficha?.hierarquia?.realidadeAutoridade ?? '');
    if (Object.prototype.hasOwnProperty.call(POR_ID, id)) return id;
    return ehASingularidade(ficha) ? 'singularidade' : 'comum';
}

export const nivelAutoridadeRealidade = (ficha) => POR_ID[autoridadeDeRealidade(ficha)].nivel;
export const infoAutoridade = (id) => (Object.prototype.hasOwnProperty.call(POR_ID, id) ? POR_ID[id] : POR_ID.comum);
export const infoTecnica = (nivel) => TECNICAS_REALIDADE[Math.max(0, Math.min(4, Math.floor(Number(nivel) || 0)))];

// A ficha manipula a realidade (ou tem alguma autoridade sobre ela)?
export const manipulaRealidade = (ficha) => tecnicaDeRealidade(ficha) > 0 || nivelAutoridadeRealidade(ficha) > 0;

// Choque entre duas manipulações: { vencedor: 'a' | 'b' | 'disputa', pelo: 'autoridade' | 'tecnica' | '', texto }.
export function compararRealidade(a, b, nomes = { a: 'A', b: 'B' }) {
    const aa = nivelAutoridadeRealidade(a);
    const ab = nivelAutoridadeRealidade(b);
    const ta = tecnicaDeRealidade(a);
    const tb = tecnicaDeRealidade(b);
    const ganha = (lado, pelo) => {
        const nome = lado === 'a' ? nomes.a : nomes.b;
        const motivo = pelo === 'autoridade'
            ? `${infoAutoridade(autoridadeDeRealidade(lado === 'a' ? a : b)).rotulo} está acima de ${infoAutoridade(autoridadeDeRealidade(lado === 'a' ? b : a)).rotulo}`
            : `mesma Autoridade, Técnica ${infoTecnica(lado === 'a' ? ta : tb).rotulo} contra ${infoTecnica(lado === 'a' ? tb : ta).rotulo}`;
        return { vencedor: lado, pelo, texto: `${nome} prevalece: ${motivo}.` };
    };
    if (aa !== ab) return ganha(aa > ab ? 'a' : 'b', 'autoridade');
    if (ta !== tb) return ganha(ta > tb ? 'a' : 'b', 'tecnica');
    return { vencedor: 'disputa', pelo: '', texto: 'Mesma Autoridade e mesma Técnica: decide a Disputa de Poder.' };
}
