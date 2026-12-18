import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { INTERVALO_DO_PASSO, acaoDaTecla, intencaoDasTeclas, proximoPasso, chaveDaPosicao, lembrarPasso, deveRessincronizar, podarAteOEco } from '../../core/teclado3D';
import { metrosEmCasas } from '../../core/relevo3D';
import { giroParaDirecao } from '../../core/camera3D';

const PASSO_MAXIMO = 0.1; // segundos: aba parada não acumula passos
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
// `aoMover(x, y, z)` grava o passo (devolve false se não aceitou: barreira, o Mestre escolhendo casa...). Segurar a
// tecla repete um passo a cada `intervalo` segundos.
// `ativo` já vem falso quando o tabuleiro não está em uso (o último clique foi fora dele): aí as teclas são da página.
// 🔮 `previsao` (ref): cada passo aceito vai também para ela ({ seq, nome, x, y, alt em casas, ritmo }), e o token
// (TokenAnimado3D) já sai andando no mesmo quadro, sem esperar a posição das regras voltar (o NPC volta pelo servidor).
export default function MovimentoPorTeclado3D({ ativo, foco, alturas, mapSize, escala, intervalo = INTERVALO_DO_PASSO, aoMover, previsao = null }) {
    const { camera } = useThree();
    const acoes = useRef(new Set());
    const relogio = useRef(0);
    const proximo = useRef(0);
    const ultimoPasso = useRef(-Infinity);
    const compasso = useRef(-Infinity); // o horário "certo" do último passo (sem o atraso do quadro)
    const alvo = useRef(null); // onde o teclado já mandou ele ficar (a posição das props pode chegar um pouco depois)
    const giro = useRef(0);
    const direcao = useMemo(() => new Vector3(), []);
    const dados = useRef(null);
    dados.current = { alturas, mapSize, escala, intervalo, aoMover, foco, previsao };
    const enviados = useRef([]); // passos já mandados (o eco deles nas props não é movimento de fora)

    // Outro personagem (o Mestre trocou de NPC) ou saiu do Mapa: esquece o alvo; o próximo passo parte da posição dele.
    const nomeDoFoco = foco ? foco.nome || '' : null;
    useEffect(() => { alvo.current = null; ultimoPasso.current = -Infinity; compasso.current = -Infinity; enviados.current = []; }, [nomeDoFoco]);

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
        // No compasso: segurando a tecla, cada passo conta do horário certo do anterior (não do quadro em que ele saiu),
        // assim os passos não atrasam um quadro cada um e emendam certinho na animação do token (que faz a mesma conta).
        // O primeiro passo (ou depois de uma pausa) conta deste quadro.
        const devido = compasso.current + intervaloAgora;
        const naHora = relogio.current - devido;
        const horario = naHora >= 0 && naHora <= PASSO_MAXIMO ? devido : relogio.current;
        proximo.current = horario + intervaloAgora;
        // Vale o alvo do próprio teclado (as props chegam depois, e as do NPC bem depois); só volta para a posição das
        // regras quando ela mostra um lugar que não é eco de um passo dele (mudou por fora: clique, arremesso, o Mestre...).
        const regras = { x: Number(d.foco.x) || 0, y: Number(d.foco.y) || 0, z: Number(d.foco.z) || 0 };
        enviados.current = podarAteOEco(enviados.current, chaveDaPosicao(regras));
        if (deveRessincronizar(alvo.current, regras, enviados.current, relogio.current)) {
            alvo.current = regras;
            // A posição de onde ele parte também é conhecida: props atrasadas que ainda a mostram não são movimento de fora.
            enviados.current = lembrarPasso(enviados.current, chaveDaPosicao(regras), relogio.current);
        }
        camera.getWorldDirection(direcao);
        if (Math.hypot(direcao.x, direcao.z) > OLHANDO_RETO_PARA_BAIXO) giro.current = giroParaDirecao(direcao.x, direcao.z);
        const passo = proximoPasso(alvo.current, intencaoDasTeclas(acoes.current), giro.current, d);
        if (!passo) return;
        const aceito = d.aoMover ? d.aoMover(passo.x, passo.y, passo.z) : undefined;
        if (aceito === false) return; // recusado: continua onde estava (o próximo passo tenta de novo)
        alvo.current = { x: passo.x, y: passo.y, z: passo.z };
        ultimoPasso.current = relogio.current;
        compasso.current = horario;
        enviados.current = lembrarPasso(enviados.current, chaveDaPosicao(passo), relogio.current);
        const p = d.previsao;
        if (p) {
            const seq = (p.current?.seq || 0) + 1;
            p.current = { seq, nome: d.foco.nome || '', x: passo.x, y: passo.y, alt: metrosEmCasas(passo.z, d.escala), ritmo: intervaloAgora };
        }
    });

    return null;
}
