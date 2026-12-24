// 🌀 Aplica a absorção do Domínio Simples (core/absorverGasto.js) logo depois de um golpe gastar energia. Roda no app de quem atacou e só
// grava os campos que mudaram na ficha do dono.
import useStore, { sanitizarNome } from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem } from './firebase-sync';
import { absorcoesDoGolpe } from '../core/absorverGasto';
import { FATOR_EXIBICAO_VITAIS } from '../core/vitals';
import { habilidadeEhSecreta } from '../core/habilidadesPoder';
import { ocultoPara } from '../core/invocacao';
import { separarEnergias } from '../core/energiaEscondida';
import { ROTULO_ENERGIA_SUPORTE } from './suporte';

export function absorverGastoDoGolpe(drenos, { atacante, fichaAtacante } = {}) {
    try {
        const st = useStore.getState();
        if (!atacante || !fichaAtacante || !Array.isArray(drenos) || drenos.length === 0) return;
        const fichas = { ...(st.personagens || {}) };
        // A ficha de quem ataca é a passada (a do store pode estar sob a chave sanitizada): sem isto ela contaria como outra pessoa.
        delete fichas[sanitizarNome(atacante)];
        fichas[atacante] = fichaAtacante;
        absorcoesDoGolpe({ atacante, fichas, drenos, cenario: st.cenario }).forEach(({ dono, poder, campos, ganhos }) => {
            salvarCamposPersonagem(dono, campos);
            const texto = Object.keys(ganhos).filter(k => ganhos[k] >= FATOR_EXIBICAO_VITAIS).map(k => `${Math.floor(ganhos[k] / FATOR_EXIBICAO_VITAIS).toLocaleString('pt-BR')} de ${ROTULO_ENERGIA_SUPORTE[k] || k}`).join(' e ');
            if (!texto) return;
            const frase = `🌀 ${dono} absorveu ${texto} do golpe de ${atacante} (${poder.nome || 'Domínio Simples'})`;
            // Dono ou atacante oculto no Mapa, Habilidade secreta ou energia escondida: só o Mestre lê.
            const oculto = (nome) => ocultoPara({ nome, ficha: fichas[nome], tokensOcultos: st.cenario && st.cenario.tokensOcultos });
            const energiaEscondida = separarEnergias(fichaAtacante, Object.keys(ganhos)).escondidas.length > 0;
            const segredo = habilidadeEhSecreta(poder) || oculto(dono) || oculto(atacante) || energiaEscondida;
            enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: segredo ? '🌀 A energia do golpe foi absorvida por alguém.' : frase, ...(segredo ? { textoMestre: frase } : {}) });
        });
    } catch (e) { console.error('Absorver o gasto falhou', e); }
}
