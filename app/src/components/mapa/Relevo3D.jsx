import React, { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { Object3D, DodecahedronGeometry } from 'three';
import { FORMAS_RELEVO, agruparPorForma, encaixeDaParte, materialDaParte } from '../../core/relevo3D';

// Objeto auxiliar só para montar as matrizes das peças (não entra na cena).
const auxiliar = new Object3D();
const DEITADO = Math.PI / 2;
const GIRO_PIRAMIDE = Math.PI / 4; // as 4 faces do cone alinhadas com as paredes da casa
const RAIO_PIRAMIDE = Math.SQRT1_2; // a ponta das faces chega nos cantos de uma casa de largura 1

// O dodecaedro do three não tem vértice no eixo Y: com raio 0.5 ele só chega a ±0.467. Esticado para ter altura exata 1,
// o topo da rocha/escombros fica exatamente na altura da regra (como todas as outras formas). Uma só, compartilhada.
const DODECAEDRO = (() => {
    const g = new DodecahedronGeometry(0.5);
    g.computeBoundingBox();
    const alto = g.boundingBox.max.y - g.boundingBox.min.y;
    if (alto > 0) g.scale(1, 1 / alto, 1);
    g.computeBoundingBox();
    return g;
})();

// Geometrias de tamanho 1 (largura e altura), centradas, para a escala de cada peça dar o tamanho certo.
function Geometria({ tipo }) {
    switch (tipo) {
        case 'cone': return <coneGeometry args={[0.5, 1, 12]} />;
        case 'piramide': return <coneGeometry args={[RAIO_PIRAMIDE, 1, 4]} />;
        case 'esfera': return <sphereGeometry args={[0.5, 12, 10]} />;
        case 'cilindro': return <cylinderGeometry args={[0.5, 0.5, 1, 12]} />;
        case 'octaedro': return <octahedronGeometry args={[0.5]} />;
        case 'dodecaedro': return <primitive object={DODECAEDRO} attach="geometry" dispose={null} />;
        default: return <boxGeometry args={[1, 1, 1]} />;
    }
}

// Uma peça (ex.: o telhado das casas) de todos os blocos dessa forma num único desenho (instancedMesh).
function PecasDaParte({ parte, blocos, aoClicarCasa }) {
    const malha = useRef(null);

    useLayoutEffect(() => {
        const m = malha.current;
        if (!m || typeof m.setMatrixAt !== 'function') return;
        blocos.forEach((b, i) => {
            const { posicao, escala, deitado } = encaixeDaParte(b, parte);
            auxiliar.position.set(posicao[0], posicao[1], posicao[2]);
            auxiliar.rotation.set(0, parte.geometria === 'piramide' ? GIRO_PIRAMIDE : 0, deitado ? DEITADO : 0);
            auxiliar.scale.set(escala[0], escala[1], escala[2]);
            auxiliar.updateMatrix();
            m.setMatrixAt(i, auxiliar.matrix);
        });
        m.instanceMatrix.needsUpdate = true;
        // Sem isso o clique (raycast) continua usando o tamanho antigo das peças.
        if (typeof m.computeBoundingSphere === 'function') m.computeBoundingSphere();
    }, [blocos, parte]);

    // Clicar numa peça é clicar na casa dela, igual ao 2D.
    const clicar = useCallback((e) => {
        e.stopPropagation();
        const b = blocos[e.instanceId];
        if (b && aoClicarCasa) aoClicarCasa(b.x, b.y);
    }, [blocos, aoClicarCasa]);

    const material = materialDaParte(parte);
    return (
        <instancedMesh ref={malha} args={[undefined, undefined, blocos.length]} castShadow receiveShadow onClick={clicar}>
            <Geometria tipo={parte.geometria} />
            <meshStandardMaterial color={material.cor} emissive={material.brilho} emissiveIntensity={material.emissao} roughness={0.85} flatShading />
        </instancedMesh>
    );
}

export default function Relevo3D({ blocos, aoClicarCasa }) {
    const grupos = useMemo(() => agruparPorForma(blocos), [blocos]);
    return (
        <group>
            {Object.entries(grupos).map(([forma, lista]) => FORMAS_RELEVO[forma].map((parte, i) => (
                // A quantidade de peças é fixa no instancedMesh: mudou, monta outro.
                <PecasDaParte key={`${forma}-${i}-${lista.length}`} parte={parte} blocos={lista} aoClicarCasa={aoClicarCasa} />
            )))}
        </group>
    );
}
