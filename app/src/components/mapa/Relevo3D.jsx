import React, { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { Object3D } from 'three';
import { CORES_RELEVO, agruparPorTipo } from '../../core/relevo3D';

// Objeto auxiliar só para montar as matrizes das colunas (não entra na cena).
const auxiliar = new Object3D();

// Todas as colunas de um tipo num único desenho (instancedMesh): até 900 casas sem pesar.
function ColunasDoTipo({ tipo, blocos, aoClicarCasa }) {
    const malha = useRef(null);

    useLayoutEffect(() => {
        const m = malha.current;
        if (!m || typeof m.setMatrixAt !== 'function') return;
        blocos.forEach((b, i) => {
            auxiliar.position.set(b.x + 0.5, b.altura / 2, b.y + 0.5);
            auxiliar.scale.set(1, b.altura, 1);
            auxiliar.updateMatrix();
            m.setMatrixAt(i, auxiliar.matrix);
        });
        m.instanceMatrix.needsUpdate = true;
        // Sem isso o clique (raycast) continua usando o tamanho antigo das colunas.
        if (typeof m.computeBoundingSphere === 'function') m.computeBoundingSphere();
    }, [blocos]);

    // Clicar numa coluna é clicar na casa dela, igual ao 2D.
    const clicar = useCallback((e) => {
        e.stopPropagation();
        const b = blocos[e.instanceId];
        if (b && aoClicarCasa) aoClicarCasa(b.x, b.y);
    }, [blocos, aoClicarCasa]);

    const cor = CORES_RELEVO[tipo];
    return (
        <instancedMesh ref={malha} args={[undefined, undefined, blocos.length]} onClick={clicar}>
            {cor.forma === 'cone' ? <coneGeometry args={[0.45, 1, 10]} /> : <boxGeometry args={[0.98, 1, 0.98]} />}
            <meshStandardMaterial color={cor.base} emissive={cor.brilho} emissiveIntensity={0.04} roughness={0.9} flatShading />
        </instancedMesh>
    );
}

export default function Relevo3D({ blocos, aoClicarCasa }) {
    const grupos = useMemo(() => agruparPorTipo(blocos), [blocos]);
    return (
        <group>
            {Object.entries(grupos).map(([tipo, lista]) => (
                // A quantidade de colunas é fixa no instancedMesh: mudou, monta outro.
                <ColunasDoTipo key={`${tipo}-${lista.length}`} tipo={tipo} blocos={lista} aoClicarCasa={aoClicarCasa} />
            ))}
        </group>
    );
}
