import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Object3D } from 'three';
import {
    COR_IMPACTO, COR_ESTILHACO, DURACAO_DO_EFEITO,
    lugarDoImpacto, ondaDeImpacto, estilhacosDasQuebradas, posicaoDoEstilhaco, opacidadeDoEfeito,
} from '../../core/arremesso3D';

const PASSO_MAXIMO = 0.1; // segundos: aba parada não pula a animação inteira de uma vez
const auxiliar = new Object3D();

// 💥 Efeitos de um arremesso no 3D (cenario.efeitoArremesso, enquanto dura): a onda de choque onde ele bateu e os
// estilhaços das estruturas que ele atravessou. O voo do próprio personagem fica em TokenAnimado3D.jsx.
// Monte com key={efeito.id}: cada arremesso começa do zero.
export default function EfeitosArremesso3D({ efeito, alturaFinal = 0 }) {
    const relogio = useRef(0);
    const onda = useRef(null);
    const flash = useRef(null);
    const pedras = useRef(null);
    const impacto = useMemo(() => lugarDoImpacto(efeito, alturaFinal), [efeito, alturaFinal]);
    const estilhacos = useMemo(() => estilhacosDasQuebradas(efeito?.quebradas), [efeito]);

    // Coloca os estilhaços no lugar antes do primeiro quadro (senão aparecem todos na origem por um instante).
    useLayoutEffect(() => {
        if (pedras.current?.setMatrixAt) desenharPedras(0);
    }, [estilhacos]); // eslint-disable-line react-hooks/exhaustive-deps

    function desenharPedras(t) {
        const malha = pedras.current;
        if (!malha?.setMatrixAt) return;
        for (let i = 0; i < estilhacos.length; i++) {
            const e = estilhacos[i];
            const p = posicaoDoEstilhaco(e, t);
            auxiliar.position.set(p.x, p.y, p.z);
            auxiliar.rotation.set(p.angulo, p.angulo * 0.7, 0);
            auxiliar.scale.setScalar(e.tamanho);
            auxiliar.updateMatrix();
            malha.setMatrixAt(i, auxiliar.matrix);
        }
        malha.instanceMatrix.needsUpdate = true;
    }

    useFrame((_, delta) => {
        relogio.current += Math.min(delta, PASSO_MAXIMO);
        const t = relogio.current;
        const some = opacidadeDoEfeito(t, DURACAO_DO_EFEITO);
        if (onda.current) {
            const o = ondaDeImpacto(t);
            onda.current.visible = o.visivel;
            onda.current.scale.setScalar(o.raio);
            onda.current.material.opacity = o.opacidade * 0.9;
        }
        if (flash.current) {
            const o = ondaDeImpacto(t * 1.6);
            flash.current.visible = o.visivel;
            flash.current.scale.setScalar(0.25 + o.raio * 0.35);
            flash.current.material.opacity = o.opacidade * 0.8;
        }
        if (pedras.current) {
            desenharPedras(t);
            pedras.current.material.opacity = some;
        }
    });

    return (
        <>
            {impacto && (
                <>
                    <mesh ref={onda} position={[impacto[0], impacto[1] + 0.06, impacto[2]]} rotation={[-Math.PI / 2, 0, 0]}>
                        <ringGeometry args={[0.82, 1, 40]} />
                        <meshBasicMaterial color={COR_IMPACTO} transparent opacity={0.9} depthWrite={false} toneMapped={false} />
                    </mesh>
                    <mesh ref={flash} position={[impacto[0], impacto[1] + 0.5, impacto[2]]}>
                        <sphereGeometry args={[1, 16, 12]} />
                        <meshBasicMaterial color={COR_IMPACTO} transparent opacity={0.8} depthWrite={false} toneMapped={false} />
                    </mesh>
                </>
            )}
            {/* Poucos estilhaços: mais barato desenhar sempre do que recalcular a esfera de recorte a cada quadro. */}
            {estilhacos.length > 0 && (
                <instancedMesh ref={pedras} args={[undefined, undefined, estilhacos.length]} castShadow frustumCulled={false}>
                    <boxGeometry args={[1, 1, 1]} />
                    <meshStandardMaterial color={COR_ESTILHACO} roughness={0.9} transparent />
                </instancedMesh>
            )}
        </>
    );
}
