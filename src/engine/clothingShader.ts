import * as THREE from 'three';

export function configureClothing(material:THREE.MeshStandardMaterial,pants:string,color:string,bounds:THREE.Box3,size:THREE.Vector3,skin="#af7451",portrait=false){
  material.onBeforeCompile = (shader) => {
    shader.uniforms.portraitWeight={value:portrait?1:0};
    shader.uniforms.skinTone={value:new THREE.Color(skin)};
    shader.uniforms.trouserColor = { value: new THREE.Color(pants) };
    shader.uniforms.fabricColor = { value: new THREE.Color(color) };
    shader.uniforms.bodyMin = { value: bounds.min };
    shader.uniforms.bodySize = { value: size };
    shader.vertexShader = `uniform vec3 bodyMin, bodySize;
      varying float garmentX; varying float fabricMask, denimMask, garmentHeight;
      ` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 bindPos = (position - bodyMin) / bodySize;
      garmentHeight = bindPos.y; garmentX=bindPos.x;
      denimMask = smoothstep(0.06, 0.12, bindPos.y) * (1.0 - smoothstep(0.43, 0.50, bindPos.y));
      fabricMask = smoothstep(0.49, 0.54, bindPos.y)
        * (1.0 - smoothstep(0.78, 0.83, bindPos.y))
        * (1.0 - smoothstep(0.28, 0.38, abs(bindPos.x - 0.5)));
    `);
    shader.fragmentShader = `uniform float portraitWeight; uniform vec3 fabricColor, trouserColor, skinTone;
      varying float garmentX; varying float fabricMask, denimMask, garmentHeight;
      ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      float luminance = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      // Preserve authored hair, sclera and shadow detail; tint only warm skin texels.
      float warmth=smoothstep(.025,.13,diffuseColor.r-diffuseColor.b);
      float skinMask=warmth*smoothstep(.82,.87,garmentHeight)*smoothstep(.025,.13,luminance);
      diffuseColor.rgb=mix(diffuseColor.rgb,skinTone*(.14+2.7*luminance),skinMask*.28);
      diffuseColor.rgb = mix(diffuseColor.rgb, trouserColor * (0.16 + 1.6 * luminance), denimMask * 0.52);
      diffuseColor.rgb = mix(diffuseColor.rgb, fabricColor * (0.10 + 1.7 * luminance), fabricMask * 0.83);
      float neck=portraitWeight*smoothstep(.818,.847,garmentHeight)*smoothstep(.005,.05,diffuseColor.r-diffuseColor.b)*(1.-smoothstep(.055,.113,abs(garmentX-.5)));
      diffuseColor.rgb=mix(diffuseColor.rgb,skinTone*(.42+.39*luminance),neck);
      float seam = 1.0-smoothstep(.002,.007,abs(garmentX-.5));
      float stripe = smoothstep(.81,.98,cos(garmentHeight*181.));
      float check = smoothstep(.77,.95,cos(garmentX*122.));
      float closeup=1.0-smoothstep(.002,.012,fwidth(garmentHeight));
      if(fabricColor.r>fabricColor.b)
        diffuseColor.rgb*=1.-closeup*fabricMask*(.21*stripe+.19*check+.35*seam);
      diffuseColor.rgb*=1.-denimMask*.28*(1.-smoothstep(.002,.009,abs(garmentHeight-.125)));
      float piping = 1.0 - smoothstep(.004,.008,abs(garmentHeight-.696));
      float hem = 1.0 - smoothstep(.01,.02,abs(garmentHeight-.545));
      diffuseColor.rgb *= 1.0 - hem * fabricMask * .32;
      if (fabricColor.b > fabricColor.r) diffuseColor.rgb += vec3(.15,.14,.11) * piping * fabricMask;
    `);
  };
}
