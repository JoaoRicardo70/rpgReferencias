import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { registrarCapturador3D } from '../../services/capturaTela';
import { escalaDaFoto } from '../../core/visaoSexta';

// 👁️ Deixa a Sexta-Feira ver a cena 3D (services/capturaTela.js): o canvas WebGL apaga a imagem depois de cada quadro,
// então a foto desenha a cena de novo e copia o canvas na mesma hora, já reduzida para no máximo 1280 px de largura.
export default function CapturadorDaCena3D() {
    const gl = useThree(s => s.gl);
    const scene = useThree(s => s.scene);
    const camera = useThree(s => s.camera);
    useEffect(() => registrarCapturador3D(() => {
        const canvas = gl && gl.domElement;
        if (!canvas || !canvas.width || !canvas.height) return null;
        gl.render(scene, camera);
        const escala = escalaDaFoto(canvas.width);
        if (escala >= 1 || typeof document === 'undefined') return canvas.toDataURL('image/jpeg', 0.75);
        const menor = document.createElement('canvas');
        menor.width = Math.round(canvas.width * escala);
        menor.height = Math.round(canvas.height * escala);
        const ctx = menor.getContext('2d');
        if (!ctx) return canvas.toDataURL('image/jpeg', 0.75);
        ctx.drawImage(canvas, 0, 0, menor.width, menor.height);
        return menor.toDataURL('image/jpeg', 0.75);
    }), [gl, scene, camera]);
    return null;
}
