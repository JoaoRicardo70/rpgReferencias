// 🔓 Selos da Hierarquia da Alma (Poder, Infinity, Singularidade com o Grau, Poderes Oculares) e o Acesso de A Singularidade,
// pelo Painel do Mestre ou pela ficha. A regra fica em core/partesClassificacao.js e core/singularidadeAcesso.js.
// A própria ficha muda no store (salva com debounce); as outras gravam só o campo no Firebase (nunca a ficha inteira).
import useStore, { sanitizarNome } from '../stores/useStore';
import { salvarFichaSilencioso, salvarCamposPersonagem } from './firebase-sync';
import { ehNomeFantasma } from '../core/ilusoes';
import { SELOS_HIERARQUIA, valorDoSelo, grauDaSingularidade, grauParaReligar } from '../core/partesClassificacao';
import { normalizarAcesso } from '../core/singularidadeAcesso';

async function gravarCampoHierarquia(nome, campo, valor) {
    const st = useStore.getState();
    if (!st.isMestre || !nome || ehNomeFantasma(nome)) return false;
    if (sanitizarNome(nome) === sanitizarNome(st.meuNome || '')) {
        st.updateFicha((f) => {
            if (!f.hierarquia || typeof f.hierarquia !== 'object') f.hierarquia = {};
            f.hierarquia[campo] = valor;
        });
        salvarFichaSilencioso();
        return true;
    }
    // Personagem apagado nesse meio-tempo: não recria um nó só com este campo.
    if (!(st.personagens || {})[nome] && !(st.personagens || {})[sanitizarNome(nome)]) return false;
    try {
        return await salvarCamposPersonagem(nome, { [`hierarquia/${campo}`]: valor });
    } catch (e) {
        return false;
    }
}

// Liga/desliga um selo. Para a Singularidade, `grau` escolhe o Grau ao ligar (padrão: Grau 3).
export async function definirSeloHierarquia(nome, seloId, liberar, grau) {
    const selo = SELOS_HIERARQUIA.find(s => s.id === seloId);
    if (!selo) return false;
    if (seloId === 'singularidade') {
        // Selar guarda o Grau atual; religar volta nele (senão, Grau 3).
        const st = useStore.getState();
        const ficha = sanitizarNome(nome) === sanitizarNome(st.meuNome || '') ? st.minhaFicha : ((st.personagens || {})[nome] || (st.personagens || {})[sanitizarNome(nome)]);
        const atual = grauDaSingularidade(ficha);
        if (!liberar && atual && !(await gravarCampoHierarquia(nome, 'singularidadeGrauAnterior', atual))) return false;
        if (liberar && !grau) grau = grauParaReligar(ficha);
    }
    return gravarCampoHierarquia(nome, selo.campo, valorDoSelo(seloId, liberar, grau));
}

export async function definirGrauSingularidade(nome, grau) {
    return gravarCampoHierarquia(nome, 'singularidade', valorDoSelo('singularidade', true, grau));
}

export async function definirAcessoSingularidade(nome, acesso) {
    return gravarCampoHierarquia(nome, 'singularidadeAcesso', normalizarAcesso(acesso));
}
