import useStore from '../../stores/useStore';
import { vidaFalsaPara } from '../../core/ilusoes';

// ❤️ A porcentagem de Vida que uma ilusão faz o MEU personagem ver em si mesmo, ou null. Só a tela muda: as regras
// (dano, morte, Fúria) continuam usando a Vida real da ficha. O Mestre nunca é enganado.
export default function useMinhaVidaFalsa() {
    const pct = useStore((s) => {
        if (!s || s.isMestre || !s.cenario || !s.cenario.ilusoes) return null;
        return vidaFalsaPara(s.cenario.ilusoes, s.meuNome, s.personagens, s.meuNome);
    });
    return typeof pct === 'number' ? pct : null;
}
