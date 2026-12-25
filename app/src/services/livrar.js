// ==========================================
// 🔓 TENTAR SE LIVRAR — a decisão do Mestre e a dica do Instinto. Regras puras em core/livrar.js.
// ==========================================
import useStore from '../stores/useStore';
import { salvarCamposPersonagem, salvarFichaSilencioso } from './firebase-sync';
import { avisarAgarrao } from './agarrao';
import { removerEstadoComDuracao } from '../core/duracaoEstados';
import { nomeDoEstado, iconeDoEstado } from '../core/condicoes';
import { criarDica, restosDePrisao, tentativaPendente } from '../core/livrar';

const fichaDe = (nome) => {
    const st = useStore.getState();
    return nome === st.meuNome ? st.minhaFicha : st.personagens?.[nome];
};

export function anunciarTentativa(nome, estado) {
    avisarAgarrao(`🔓 ${nome} tenta se livrar: ${iconeDoEstado(estado)} ${nomeDoEstado(estado)}.`, [nome]);
}

// O Mestre decide a tentativa pendente. Devolve false se ela já não existe ou se o servidor recusou.
export async function resolverTentativa(nome, soltou) {
    const st = useStore.getState();
    const ficha = fichaDe(nome);
    const t = tentativaPendente(ficha);
    if (!st.isMestre || !t) return false;
    if (nome === st.meuNome) {
        st.updateFicha((f) => {
            if (soltou) removerEstadoComDuracao(f, t.estado);
            delete f.combate.tentativaLivrar;
        });
        salvarFichaSilencioso();
    } else {
        const campos = { 'combate/tentativaLivrar': null };
        if (soltou) {
            const clone = JSON.parse(JSON.stringify(ficha));
            removerEstadoComDuracao(clone, t.estado);
            campos.condicoes = clone.condicoes || null;
            campos.duracaoEstados = clone.duracaoEstados || null;
        }
        if ((await salvarCamposPersonagem(nome, campos)) === false) {
            st.adicionarAviso?.('Não foi possível gravar a decisão. Tente de novo.', 'alerta');
            return false;
        }
    }
    const estado = `${iconeDoEstado(t.estado)} ${nomeDoEstado(t.estado)}`;
    avisarAgarrao(soltou ? `🔓 ${nome} se livrou: ${estado}.` : `⛓️ ${nome} não conseguiu se livrar: ${estado}.`, [nome]);
    return true;
}

// Texto vazio apaga a dica.
export function enviarDica(nome, texto) {
    const st = useStore.getState();
    const ficha = fichaDe(nome);
    if (!st.isMestre || !ficha) return false;
    const dica = criarDica(ficha, texto);
    if (nome === st.meuNome) {
        st.updateFicha((f) => {
            if (!f.combate) f.combate = {};
            if (dica) f.combate.dicaInstinto = dica; else delete f.combate.dicaInstinto;
        });
        salvarFichaSilencioso();
    } else {
        Promise.resolve(salvarCamposPersonagem(nome, { 'combate/dicaInstinto': dica }))
            .then((ok) => { if (ok === false) st.adicionarAviso?.('Não foi possível gravar a dica. Tente de novo.', 'alerta'); });
    }
    return true;
}

// A prisão acabou por outro caminho (duração, remoção à mão, soltar): a tentativa e a dica antigas não podem valer para a próxima.
// Cada um limpa a própria ficha; o Mestre, a de todos (NPCs).
export function limparRestosDePrisao({ meuNome, minhaFicha, personagens, isMestre }) {
    const meus = restosDePrisao(minhaFicha);
    if (meuNome && meus.length > 0) {
        useStore.getState().updateFicha((f) => { meus.forEach((c) => { delete f.combate[c]; }); });
        salvarFichaSilencioso();
    }
    if (!isMestre) return;
    Object.entries(personagens || {}).forEach(([nome, ficha]) => {
        if (nome === meuNome) return;
        const restos = restosDePrisao(ficha);
        if (restos.length > 0) salvarCamposPersonagem(nome, Object.fromEntries(restos.map(c => [`combate/${c}`, null])));
    });
}
