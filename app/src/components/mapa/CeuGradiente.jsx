import React, { useLayoutEffect, useMemo } from 'react';
import { BackSide, Color } from 'three';

// Céu em degradê (horizonte -> topo) numa esfera grande em volta do tabuleiro. Abaixo do horizonte fica a cor do
// horizonte, a mesma da névoa: o chão distante some nela sem emenda (passa pelo mesmo ajuste de tons do resto da cena).
const VERTICE = `
varying vec3 vDirecao;
void main() {
    vDirecao = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENTO = `
uniform vec3 topo;
uniform vec3 horizonte;
varying vec3 vDirecao;
void main() {
    float h = clamp(vDirecao.y, 0.0, 1.0);
    gl_FragColor = vec4(mix(horizonte, topo, pow(h, 0.55)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`;

export default function CeuGradiente({ topo, horizonte, centro, raio = 450 }) {
    // Um só objeto de uniforms (o shader guarda o que viu ao compilar); trocar de bioma só muda os valores.
    const uniforms = useMemo(() => ({ topo: { value: new Color() }, horizonte: { value: new Color() } }), []);
    useLayoutEffect(() => {
        uniforms.topo.value.set(topo);
        uniforms.horizonte.value.set(horizonte);
    }, [uniforms, topo, horizonte]);
    return (
        <mesh position={centro} renderOrder={-1}>
            <sphereGeometry args={[raio, 32, 16]} />
            <shaderMaterial side={BackSide} depthWrite={false} fog={false} uniforms={uniforms} vertexShader={VERTICE} fragmentShader={FRAGMENTO} />
        </mesh>
    );
}
