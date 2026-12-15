// ============================================================================
// ⚔️ COMO SE USA — o jeito de usar uma Habilidade (ficha.poderes) ou Técnica (ficha.ataquesElementais). Lógica pura.
//
//  Habilidade (campo `uso`):
//    'ligar'   (padrão) liga/desliga; enquanto ligada, os bônus e o dano entram em todo golpe.
//    'ataque'  entra no PRÓXIMO golpe e desliga sozinha quando ele termina (depois dos reusos).
//    'infusao' gasta uma Ação Bônus ao ligar; o dano dela soma ao próximo golpe e ela desliga quando ele termina.
//    'direto'  não liga: tem um botão Usar que escolhe os alvos e aplica Dano/Estados/Cura/Empurrão na hora (core/usoDireto.js).
//  Técnica (campo `uso`):
//    ''        memorizada: fica equipada e entra em todo golpe até ser esquecida.
//    'infusao' gasta uma Ação Bônus no golpe; desequipa sozinha quando ele termina.
//
//  Tipos de dano escolhidos na hora (`tiposDanoEscolha: true`): a fonte tem vários tipos, mas cada golpe usa UM deles
//  (ex.: um golpe que é Perfurante OU Cortante conforme foi feito). Quem ataca escolhe; sem escolha vale o 1º.
// ============================================================================
import { normalizarTiposDano } from './tiposDano.js';

export const USOS_HABILIDADE = [
    { id: 'ligar', rotulo: 'Liga/Desliga', dica: 'Ligada, os bônus e o dano entram em todo golpe até você desligar.' },
    { id: 'ataque', rotulo: 'Ataque', dica: 'Entra no próximo golpe e desliga sozinha quando ele termina.' },
    { id: 'infusao', rotulo: 'Infusão (Ação Bônus)', dica: 'Gasta uma Ação Bônus; o dano dela soma ao próximo golpe e ela desliga quando ele termina.' },
    { id: 'direto', rotulo: 'Uso direto em alvos', dica: 'Não liga: o botão Usar escolhe os alvos e aplica o Dano, os Estados, a Cura ou o Empurrão na hora. Configure os efeitos no cartão.' },
];

export const USOS_TECNICA = [
    { id: '', rotulo: 'Memorizada', dica: 'Fica equipada e entra em todo golpe até ser esquecida.' },
    { id: 'infusao', rotulo: 'Infusão (Ação Bônus)', dica: 'Gasta uma Ação Bônus no golpe; desequipa sozinha quando ele termina.' },
];

const IDS_HABILIDADE = USOS_HABILIDADE.map(u => u.id);

export function normalizarUsoHabilidade(v) {
    return IDS_HABILIDADE.includes(v) ? v : 'ligar';
}

export function normalizarUsoTecnica(v) {
    return v === 'infusao' ? 'infusao' : '';
}

export const rotuloUsoHabilidade = (v) => (USOS_HABILIDADE.find(u => u.id === normalizarUsoHabilidade(v)) || USOS_HABILIDADE[0]).rotulo;

// Some no fim do golpe?
export const poderConsomeNoGolpe = (p) => !!p && (p.uso === 'ataque' || p.uso === 'infusao');
export const tecnicaConsomeNoGolpe = (t) => !!t && t.uso === 'infusao';

// A Ação que o uso impõe (Infusão = Ação Bônus); senão a escolhida no item.
export function tipoAcaoDoUso(uso, tipoAcao) {
    return uso === 'infusao' ? 'bonus' : tipoAcao;
}

// Fim do golpe: desliga as Habilidades de Ataque/Infusão e desequipa as Técnicas de Infusão que estavam NELE.
// `desligarPoder(ficha, id)` desliga pelo caminho certo (custoPorTurno > desligarPoderNoRascunho: vitais, escudo, cascata).
// Devolve os nomes. Só mexe no que ainda está ligado/equipado e ainda consome (pode ter mudado no meio do golpe).
export function consumirNoFimDoGolpe(ficha, { poderIds = [], tecnicaIds = [] } = {}, desligarPoder) {
    const nomes = [];
    if (!ficha) return nomes;
    const ids = new Set(poderIds.map(String));
    (Array.isArray(ficha.poderes) ? ficha.poderes : []).forEach(p => {
        if (!p || !ids.has(String(p.id)) || !p.ativa || !poderConsomeNoGolpe(p)) return;
        if (typeof desligarPoder === 'function') desligarPoder(ficha, p.id); else p.ativa = false;
        if (!p.ativa) nomes.push(p.nome);
    });
    const idsT = new Set(tecnicaIds.map(String));
    (Array.isArray(ficha.ataquesElementais) ? ficha.ataquesElementais : []).forEach(t => {
        if (!t || !idsT.has(String(t.id)) || !t.equipado || !tecnicaConsomeNoGolpe(t)) return;
        t.equipado = false;
        nomes.push(t.nome);
    });
    return nomes;
}

// ---------- Tipo de dano escolhido na hora ----------
// Chave de uma fonte do golpe: 'p:12' (Habilidade) ou 't:5' (Técnica).
export const chaveFonteGolpe = (tipo, id) => `${tipo === 'tecnica' ? 't' : 'p'}:${id}`;

export const temEscolhaDeTipo = (fonte) => !!fonte && fonte.tiposDanoEscolha === true && normalizarTiposDano(fonte.tiposDano).length > 1;

// As fontes que pedem escolha neste golpe: [{ chave, nome, tipos }].
export function fontesComEscolha(poderes = [], tecnicas = []) {
    const saida = [];
    poderes.forEach(p => { if (temEscolhaDeTipo(p)) saida.push({ chave: chaveFonteGolpe('poder', p.id), nome: p.nome || 'Habilidade', tipos: normalizarTiposDano(p.tiposDano) }); });
    tecnicas.forEach(t => { if (temEscolhaDeTipo(t)) saida.push({ chave: chaveFonteGolpe('tecnica', t.id), nome: t.nome || 'Técnica', tipos: normalizarTiposDano(t.tiposDano) }); });
    return saida;
}

// Cópias das fontes com SÓ o tipo escolhido (ou o 1º) quando pedem escolha; as outras ficam como estão.
// `escolhas` = { [chave]: tipoId }. Serve para juntarTiposDano.
export function fontesComTipoEscolhido(poderes = [], tecnicas = [], escolhas = {}) {
    const aplicar = (f, tipo) => {
        if (!temEscolhaDeTipo(f)) return f;
        const tipos = normalizarTiposDano(f.tiposDano);
        const quer = escolhas && escolhas[chaveFonteGolpe(tipo, f.id)];
        return { ...f, tiposDano: [tipos.includes(quer) ? quer : tipos[0]] };
    };
    return [...poderes.map(p => aplicar(p, 'poder')), ...tecnicas.map(t => aplicar(t, 'tecnica'))];
}
