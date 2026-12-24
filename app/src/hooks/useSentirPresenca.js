// 📡 Avisa quando alguém que se esconde entra no alcance de quem sente presenças (core/sentirPresenca.js).
//   • token oculto pelo Mestre: o aviso sai SÓ no app do Mestre, que decide o que contar;
//   • Escondido ou Invisível com o token à vista: o aviso sai no app de quem sente (e no do Mestre, para os NPCs dele).
// Um aviso por entrada no alcance. Nada vai para o Feed nem é gravado.
import { useEffect, useRef } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { alcanceDeSentir, presencasSentidas } from '../core/sentirPresenca';
import { ehNpc } from '../core/tipoPersonagem';
import { mascararNomesAgora } from '../components/shared/useCegueira';

export default function useSentirPresenca() {
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const personagens = useStore(s => s.personagens);
    const cenario = useStore(s => s.cenario);
    const isMestre = useStore(s => s.isMestre);
    const jaAvisados = useRef(new Set());

    useEffect(() => {
        const eu = sanitizarNome(meuNome || '');
        if (!eu || !minhaFicha) return;
        // O jogador só olha a própria ficha: barato quando ele não sente nada.
        if (!isMestre && alcanceDeSentir(minhaFicha, eu) <= 0) { jaAvisados.current.clear(); return; }
        const fichas = { ...(personagens || {}), [eu]: minhaFicha };
        const agora = new Set();
        presencasSentidas(isMestre ? Object.keys(fichas) : [eu], fichas, cenario, cenario && cenario.tokensOcultos).forEach(({ quemSente, sentido, soMestre }) => {
            if (soMestre ? !isMestre : !(quemSente === eu || (isMestre && ehNpc(fichas[quemSente])))) return;
            const chave = `${quemSente}|${sentido}`;
            agora.add(chave);
            if (jaAvisados.current.has(chave)) return;
            const quem = quemSente === eu ? 'Você' : quemSente;
            useStore.getState().adicionarAviso?.(soMestre
                ? `📡 ${quem} sente a presença de ${sentido}, que está oculto no Mapa. Só você vê este aviso.`
                : mascararNomesAgora(`📡 ${quem} sente a presença de ${sentido}, mesmo escondido.`), 'info');
        });
        jaAvisados.current = agora;
    }, [minhaFicha, meuNome, personagens, cenario, isMestre]);
}
