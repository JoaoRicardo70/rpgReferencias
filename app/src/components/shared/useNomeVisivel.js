import useStore from '../../stores/useStore';
import { ocultoPara } from '../../core/invocacao';
import { useNomeNaTela } from './useCegueira';

// O nome como este jogador pode vê-lo, inclusive de quem o Mestre escondeu no Mapa ("alguém oculto"). `fichas`: { nome: ficha }.
export default function useNomeVisivel(fichas) {
    const nomeNaTela = useNomeNaTela();
    const tokensOcultos = useStore(s => s.cenario?.tokensOcultos);
    const isMestre = useStore(s => s.isMestre);
    const meuNome = useStore(s => s.meuNome);
    const escondido = (n) => n !== meuNome && ocultoPara({ nome: n, ficha: (fichas || {})[n], tokensOcultos, isMestre, meuNome });
    return { nome: (n) => (escondido(n) ? 'alguém oculto' : nomeNaTela(n)), escondido };
}
