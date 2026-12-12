import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { INTERVALO_DO_PASSO, acaoDaTecla, intencaoDasTeclas, proximoPasso } from '../../core/teclado3D';
import { giroParaDirecao } from '../../core/camera3D';

const PASSO_MAXIMO = 0.1; // segundos: aba parada não acumula passos
const PASSOS_PARA_RESSINCRONIZAR = 2; // parado por mais que 2 intervalos: a posição das regras (props) volta a valer
const OLHANDO_RETO_PARA_BAIXO = 1e-3; // câmera quase vertical: a direção no chão é instável, fica a última boa

// A tecla é para outra coisa: digitar, apertar um botão/link focado, um aviso aberto.
const teclaEDeOutraCoisa = (alvo) => !!alvo && (
    alvo.isContentEditable
    || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(alvo.tagName)
    || alvo.getAttribute?.('role') === 'button'
    || !!alvo.closest?.('dialog, [role="dialog"], [role="alertdialog"]')
);

// ⌨️ WASD/setas andam, Espaço sobe e Shift/C desce (core/teclado3D.js), relativo a para onde a câmera olha. Só quando
// `ativo` (modos Seguir e 1ª pessoa, com o personagem no Mapa). `foco` = { x, y, z } (casa e metros) de quem eu movo;
// `aoMover(x, y, z)` grava o passo. Segurar a tecla repete um passo a cada `intervalo` segundos.
// `ativo` já vem falso quando o tabuleiro não está em uso (o último clique foi fora dele): aí as teclas são da página.
export default function MovimentoPorTeclado3D({ ativo, foco, alturas, mapSize, escala, intervalo = INTERVALO_DO_PASSO, aoMover }) {
    const { camera } = useThree();
    const acoes = useRef(new Set());
    const relogio = useRef(0);
    const proximo = useRef(0);
    const ultimoPasso = useRef(-Infinity);
    const alvo = useRef(null); // onde o teclado já mandou ele ficar (a posição das props pode chegar um pouco depois)
    const giro = useRef(0);
    const direcao = useMemo(() => new Vector3(), []);
    const dados = useRef(null);
    dados.current = { alturas, mapSize, escala, intervalo, aoMover, foco };

    // Outro personagem (o Mestre trocou de NPC) ou saiu do Mapa: esquece o alvo; o próximo passo parte da posição dele.
    const nomeDoFoco = foco ? foco.nome || '' : null;
    useEffect(() => { alvo.current = null; ultimoPasso.current = -Infinity; }, [nomeDoFoco]);

    useEffect(() => {
        const teclas = acoes.current;
        if (!ativo) { teclas.clear(); return undefined; }
        const apertar = (e) => {
            if (teclaEDeOutraCoisa(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
            const acao = acaoDaTecla(e.code);
            if (!acao) return;
            e.preventDefault(); // Espaço e setas não rolam a página
            if (e.repeat) return;
            teclas.add(acao);
            // Apertou agora: o passo sai na hora, mas nunca mais rápido que o intervalo (tocar várias vezes não acelera).
            proximo.current = Math.max(relogio.current, ultimoPasso.current + (dados.current.intervalo || INTERVALO_DO_PASSO));
        };
        const soltar = (e) => {
            const acao = acaoDaTecla(e.code);
            if (acao) teclas.delete(acao);
        };
        const limpar = () => teclas.clear(); // trocou de janela com a tecla apertada: o "soltar" nunca chegaria
        window.addEventListener('keydown', apertar);
        window.addEventListener('keyup', soltar);
        window.addEventListener('blur', limpar);
        return () => {
            window.removeEventListener('keydown', apertar);
            window.removeEventListener('keyup', soltar);
            window.removeEventListener('blur', limpar);
            teclas.clear();
        };
    }, [ativo]);

    useFrame((_, delta) => {
        relogio.current += Math.min(delta, PASSO_MAXIMO);
        const d = dados.current;
        if (!ativo || acoes.current.size === 0 || !d.foco || !camera) return;
        if (relogio.current < proximo.current) return;
        const intervaloAgora = d.intervalo || INTERVALO_DO_PASSO;
        proximo.current = relogio.current + intervaloAgora;
        // Andando sem parar, vale o alvo do próprio teclado (as props chegam depois); parado um pouco, vale a posição das
        // regras (pode ter mudado por fora: clique na casa, arremesso, o Mestre...).
        if (!alvo.current || relogio.current - ultimoPasso.current > intervaloAgora * PASSOS_PARA_RESSINCRONIZAR) {
            alvo.current = { x: Number(d.foco.x) || 0, y: Number(d.foco.y) || 0, z: Number(d.foco.z) || 0 };
        }
        camera.getWorldDirection(direcao);
        if (Math.hypot(direcao.x, direcao.z) > OLHANDO_RETO_PARA_BAIXO) giro.current = giroParaDirecao(direcao.x, direcao.z);
        const passo = proximoPasso(alvo.current, intencaoDasTeclas(acoes.current), giro.current, d);
        if (!passo) return;
        alvo.current = { x: passo.x, y: passo.y, z: passo.z };
        ultimoPasso.current = relogio.current;
        if (d.aoMover) d.aoMover(passo.x, passo.y, passo.z);
    });

    return null;
}
