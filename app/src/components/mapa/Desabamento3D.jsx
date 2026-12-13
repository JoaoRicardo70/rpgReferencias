import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, Object3D } from 'three';
import {
    DURACAO_DO_DESABAMENTO, COR_DA_POEIRA, COR_DA_CRATERA, ACHATAMENTO_DA_POEIRA,
    pedacosDoDesabamento, posicaoDoPedaco, nuvensDePoeira, estadoDaPoeira,
    forcaDoTremor, tremorNoInstante, crateraDoArremesso, opacidadeDaCratera,
} from '../../core/desabamento3D';

const PASSO_MAXIMO = 0.1;
const auxiliar = new Object3D();
const cor = new Color();

// 🏚️ Um desabamento no 3D (core/desabamento3D.js): pedaços caindo na cor da estrutura, poeira subindo, a câmera tremendo
// e, se alguém foi jogado contra o chão, uma cratera. `estruturaDe(x, y)` = o bloco de relevo que ESTAVA em pé na casa
// (o tabuleiro guarda o último visto, porque o relevo pode já ter virado escombro quando o efeito chega).
// Monte com key={efeito.id}; o tabuleiro desmonta ao fim de DURACAO_DO_DESABAMENTO.
// `primeiraPessoa`: lá a câmera é reposta do zero a cada quadro (ControleDeCamera3D), então o tremor do quadro anterior já
// saiu e não se desconta; nos outros modos ela anda por diferença, e o tremor anterior é tirado antes de pôr o novo.
export default function Desabamento3D({ efeito, estruturaDe, primeiraPessoa = false }) {
    const { camera } = useThree();
    const relogio = useRef(0);
    const pedras = useRef(null);
    const poeira = useRef(null);
    const cratera = useRef(null);
    const tremorAplicado = useRef([0, 0, 0]);
    const pedacos = useMemo(() => pedacosDoDesabamento(efeito?.quebradas, estruturaDe), [efeito]); // eslint-disable-line react-hooks/exhaustive-deps
    const nuvens = useMemo(() => nuvensDePoeira(efeito?.quebradas, estruturaDe), [efeito]); // eslint-disable-line react-hooks/exhaustive-deps
    const forca = useMemo(() => forcaDoTremor(efeito?.quebradas, estruturaDe), [efeito]); // eslint-disable-line react-hooks/exhaustive-deps
    const buraco = useMemo(() => crateraDoArremesso(efeito), [efeito]);

    function desenhar(t) {
        const m = pedras.current;
        if (m?.setMatrixAt) {
            for (let i = 0; i < pedacos.length; i++) {
                const p = pedacos[i];
                const pos = posicaoDoPedaco(p, t);
                auxiliar.position.set(pos.x, pos.y, pos.z);
                // Caído no chão, fica deitado (só o giro em pé): de quina ele afundaria no chão.
                const pousou = t > p.atraso && pos.y <= p.altura / 2 + 1e-9;
                if (pousou) auxiliar.rotation.set(0, pos.angulo, 0);
                else auxiliar.rotation.set(pos.angulo * 0.7, pos.angulo, pos.angulo * 0.4);
                auxiliar.scale.set(p.largura, p.altura, p.profundidade);
                auxiliar.updateMatrix();
                m.setMatrixAt(i, auxiliar.matrix);
            }
            m.instanceMatrix.needsUpdate = true;
        }
        const n = poeira.current;
        if (n?.setMatrixAt) {
            let opacidade = 0;
            for (let i = 0; i < nuvens.length; i++) {
                const e = estadoDaPoeira(nuvens[i], t);
                auxiliar.position.set(nuvens[i].x, e.y, nuvens[i].z);
                auxiliar.rotation.set(0, 0, 0);
                const raio = Math.max(0.001, e.raio);
                auxiliar.scale.set(raio, raio * ACHATAMENTO_DA_POEIRA, raio);
                auxiliar.updateMatrix();
                n.setMatrixAt(i, auxiliar.matrix);
                opacidade = Math.max(opacidade, e.opacidade);
            }
            n.instanceMatrix.needsUpdate = true;
            n.material.opacity = opacidade;
        }
        if (cratera.current?.material) cratera.current.material.opacity = opacidadeDaCratera(t);
    }

    // Cor de cada pedaço (a da estrutura) e a posição inicial antes do primeiro quadro.
    useLayoutEffect(() => {
        const m = pedras.current;
        if (m?.setColorAt) {
            pedacos.forEach((p, i) => m.setColorAt(i, cor.set(p.cor)));
            if (m.instanceColor) m.instanceColor.needsUpdate = true;
        }
        desenhar(0);
    }, [pedacos]); // eslint-disable-line react-hooks/exhaustive-deps

    // Tira o tremor que ficou aplicado na câmera ao desmontar (ela volta exatamente para onde estava).
    useLayoutEffect(() => () => {
        const [dx, dy, dz] = tremorAplicado.current;
        if (camera?.position) camera.position.set(camera.position.x - dx, camera.position.y - dy, camera.position.z - dz);
        tremorAplicado.current = [0, 0, 0];
    }, [camera]);

    useFrame((_, delta) => {
        relogio.current += Math.min(delta, PASSO_MAXIMO);
        const t = relogio.current;
        desenhar(t);
        // Tremor: tira o deslocamento do quadro anterior e põe o deste (a câmera não "anda" com o tremor).
        if (camera?.position && forca > 0) {
            const p = camera.position;
            const [ax, ay, az] = primeiraPessoa ? [0, 0, 0] : tremorAplicado.current;
            const [dx, dy, dz] = tremorNoInstante(forca, t);
            p.set(p.x - ax + dx, p.y - ay + dy, p.z - az + dz);
            tremorAplicado.current = primeiraPessoa ? [0, 0, 0] : [dx, dy, dz];
        }
    });

    return (
        <>
            {pedacos.length > 0 && (
                <instancedMesh ref={pedras} args={[undefined, undefined, pedacos.length]} castShadow receiveShadow frustumCulled={false}>
                    <boxGeometry args={[1, 1, 1]} />
                    <meshStandardMaterial roughness={0.9} />
                </instancedMesh>
            )}
            {nuvens.length > 0 && (
                <instancedMesh ref={poeira} args={[undefined, undefined, nuvens.length]} frustumCulled={false}>
                    <sphereGeometry args={[1, 12, 10]} />
                    <meshStandardMaterial color={COR_DA_POEIRA} transparent opacity={0} depthWrite={false} roughness={1} />
                </instancedMesh>
            )}
            {buraco && (
                <mesh ref={cratera} position={[buraco.x, 0.025, buraco.z]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[buraco.raio, 28]} />
                    <meshBasicMaterial color={COR_DA_CRATERA} transparent opacity={0.85} depthWrite={false} />
                </mesh>
            )}
        </>
    );
}

export { DURACAO_DO_DESABAMENTO };
