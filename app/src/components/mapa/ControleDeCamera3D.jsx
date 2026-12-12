import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
    CAMERA_SEGUIR, CAMERA_PRIMEIRA_PESSOA, SENSIBILIDADE_DO_OLHAR, LONGE_DEMAIS_AO_FOCAR,
    ALTURA_DOS_OLHOS, fracaoDeSeguir, limitarInclinacao, giroAoEntrar, posicaoAtras, alturaMinimaDaCamera, alturaParaVerOAlvo,
} from '../../core/camera3D';

const FOV_PRIMEIRA_PESSOA = 70;
const INCLINACAO_AO_ENTRAR = -0.12; // olha um pouquinho para baixo, para ver o chão à frente

// 🎥 Mexe na câmera conforme o modo (core/camera3D.js). `posicoes` = Map (num ref) com onde cada token está desenhado
// agora ([x, altura, z], escrito por TokenAnimado3D a cada quadro); `focoNome` = o personagem que eu movo.
// - seguir: o alvo da câmera vai junto com o personagem (ainda dá para girar e aproximar);
// - primeira pessoa: a câmera fica nos olhos dele; arrastar olha em volta, Esc volta para seguir.
// Fora da primeira pessoa, a câmera nunca fica dentro do relevo (`alturas`): se cair dentro de um prédio, sobe por cima dele.
// Seguindo, se um prédio fica entre a câmera e o personagem, ela sobe até ver por cima.
export default function ControleDeCamera3D({ modo, focoNome, posicoes, aoSairDaPrimeiraPessoa, alturas = null }) {
    const { camera, gl, controls } = useThree();
    const olhar = useRef({ giro: 0, inclinacao: INCLINACAO_AO_ENTRAR });
    const modoAnterior = useRef(modo);
    const fovOriginal = useRef(null);
    const sair = useRef(aoSairDaPrimeiraPessoa);
    sair.current = aoSairDaPrimeiraPessoa;
    const ultimaPosicao = useRef(null); // a última vista: se ele sair do Mapa em primeira pessoa, a câmera volta para perto dali

    const ondeEsta = () => posicoes?.current?.get?.(focoNome) || null;
    useEffect(() => { ultimaPosicao.current = null; }, [focoNome]); // outro personagem: a posição do anterior não vale

    // Trocas de modo: entrar/sair da primeira pessoa ajusta a câmera uma vez.
    useEffect(() => {
        const antes = modoAnterior.current;
        modoAnterior.current = modo;
        if (!camera) return;
        const pos = ondeEsta() || ultimaPosicao.current;
        if (modo === CAMERA_PRIMEIRA_PESSOA && antes !== CAMERA_PRIMEIRA_PESSOA) {
            if (pos) olhar.current = { giro: giroAoEntrar([camera.position.x, camera.position.y, camera.position.z], pos), inclinacao: INCLINACAO_AO_ENTRAR };
            if (camera.isPerspectiveCamera) {
                fovOriginal.current = camera.fov;
                camera.fov = FOV_PRIMEIRA_PESSOA;
                camera.updateProjectionMatrix();
            }
            camera.rotation.order = 'YXZ';
        }
        // Começou a seguir de muito longe: aproxima, atrás dele, mantendo o lado de onde se olhava.
        if (modo === CAMERA_SEGUIR && antes !== CAMERA_PRIMEIRA_PESSOA && pos && controls?.target) {
            const [cx, cy, cz] = [camera.position.x, camera.position.y, camera.position.z];
            if (Math.hypot(cx - pos[0], cy - pos[1], cz - pos[2]) > LONGE_DEMAIS_AO_FOCAR) {
                camera.position.set(...posicaoAtras(pos, giroAoEntrar([cx, cy, cz], pos)));
                controls.target.set(pos[0], pos[1], pos[2]);
                controls.update?.();
            }
        }
        if (antes === CAMERA_PRIMEIRA_PESSOA && modo !== CAMERA_PRIMEIRA_PESSOA) {
            camera.rotation.order = 'XYZ';
            if (camera.isPerspectiveCamera && fovOriginal.current) {
                camera.fov = fovOriginal.current;
                camera.updateProjectionMatrix();
            }
            // Volta para fora, atrás dele, olhando para onde ele olhava.
            if (pos && controls?.target) {
                camera.position.set(...posicaoAtras(pos, olhar.current.giro));
                controls.target.set(pos[0], pos[1], pos[2]);
                controls.update?.();
            }
        }
    }, [modo]); // eslint-disable-line react-hooks/exhaustive-deps

    // Primeira pessoa: arrastar olha em volta; Esc sai.
    useEffect(() => {
        if (modo !== CAMERA_PRIMEIRA_PESSOA || !gl?.domElement) return undefined;
        const tela = gl.domElement;
        let ultimo = null;
        const apertar = (e) => { ultimo = [e.clientX, e.clientY]; };
        const mover = (e) => {
            if (!ultimo) return;
            if (e.buttons === 0) { ultimo = null; return; } // soltou fora da janela: para de girar
            const dx = e.clientX - ultimo[0];
            const dy = e.clientY - ultimo[1];
            ultimo = [e.clientX, e.clientY];
            olhar.current = {
                giro: olhar.current.giro - dx * SENSIBILIDADE_DO_OLHAR,
                inclinacao: limitarInclinacao(olhar.current.inclinacao - dy * SENSIBILIDADE_DO_OLHAR),
            };
        };
        const soltar = () => { ultimo = null; };
        // Esc sai, mas não quando é para outra coisa (fechar um campo de texto, um aviso aberto...).
        const tecla = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented || !sair.current) return;
            const alvo = e.target;
            if (alvo && (alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName))) return;
            sair.current();
        };
        tela.addEventListener('pointerdown', apertar);
        window.addEventListener('pointermove', mover);
        window.addEventListener('pointerup', soltar);
        window.addEventListener('pointercancel', soltar);
        window.addEventListener('keydown', tecla);
        return () => {
            tela.removeEventListener('pointerdown', apertar);
            window.removeEventListener('pointermove', mover);
            window.removeEventListener('pointerup', soltar);
            window.removeEventListener('pointercancel', soltar);
            window.removeEventListener('keydown', tecla);
        };
    }, [modo, gl]);

    // Desmontou em primeira pessoa (saiu do 3D): devolve o campo de visão.
    useEffect(() => () => {
        if (camera?.isPerspectiveCamera && fovOriginal.current && modoAnterior.current === CAMERA_PRIMEIRA_PESSOA) {
            camera.fov = fovOriginal.current;
            camera.updateProjectionMatrix();
        }
    }, [camera]);

    useFrame((_, delta) => {
        // Câmera de fora (livre ou seguindo) dentro de um prédio: sobe para cima dele.
        if (camera && modo !== CAMERA_PRIMEIRA_PESSOA && alturas) {
            const minimo = alturaMinimaDaCamera(alturas, camera.position.x, camera.position.z);
            if (camera.position.y < minimo) {
                camera.position.y = minimo;
                if (modo !== CAMERA_SEGUIR) controls?.update?.();
            }
        }
        const pos = ondeEsta();
        if (!pos || !camera) return;
        // Cópia: o vetor do registro é reaproveitado e some quando o token desmonta.
        if (ultimaPosicao.current) { ultimaPosicao.current[0] = pos[0]; ultimaPosicao.current[1] = pos[1]; ultimaPosicao.current[2] = pos[2]; }
        else ultimaPosicao.current = [pos[0], pos[1], pos[2]];
        if (modo === CAMERA_PRIMEIRA_PESSOA) {
            camera.position.set(pos[0], pos[1] + ALTURA_DOS_OLHOS, pos[2]);
            camera.rotation.set(olhar.current.inclinacao, olhar.current.giro, 0, 'YXZ');
            return;
        }
        if (modo === CAMERA_SEGUIR && controls?.target) {
            const alvo = controls.target;
            const f = fracaoDeSeguir(delta);
            const dx = (pos[0] - alvo.x) * f; const dy = (pos[1] - alvo.y) * f; const dz = (pos[2] - alvo.z) * f;
            alvo.set(alvo.x + dx, alvo.y + dy, alvo.z + dz);
            camera.position.set(camera.position.x + dx, camera.position.y + dy, camera.position.z + dz);
            // Um prédio entre a câmera e ele: a câmera sobe aos poucos até enxergar por cima.
            const precisa = alturaParaVerOAlvo(alturas, [camera.position.x, camera.position.y, camera.position.z], [alvo.x, alvo.y, alvo.z]);
            if (camera.position.y < precisa) camera.position.y += (precisa - camera.position.y) * fracaoDeSeguir(delta, 4);
            controls.update?.();
        }
    });

    return null;
}
