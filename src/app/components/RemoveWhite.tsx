import { useEffect, useRef, useState, useCallback } from "react";

export function RemoveWhite() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [downloadUrl, setDownloadUrl] = useState<string>("");
  const [tolerance, setTolerance] = useState(30);
  const [imageSrc, setImageSrc] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");

  // Revoke previous object URL to avoid memory leaks
  const prevObjectUrl = useRef<string>("");

  const handleFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;

    if (prevObjectUrl.current) {
      URL.revokeObjectURL(prevObjectUrl.current);
    }

    const url = URL.createObjectURL(file);
    prevObjectUrl.current = url;
    setImageSrc(url);
    setFileName(file.name.replace(/\.[^.]+$/, "") + "-sans-blanc.png");
    setDownloadUrl("");
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  useEffect(() => {
    if (imageSrc) processImage(tolerance);
  }, [tolerance, imageSrc]);

  function processImage(tol: number) {
    const canvas = canvasRef.current;
    if (!canvas || !imageSrc) return;

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      const visited = new Uint8Array(canvas.width * canvas.height);
      const queue: number[] = [];

      const seeds = [
        0,
        canvas.width - 1,
        (canvas.height - 1) * canvas.width,
        canvas.height * canvas.width - 1,
      ];

      function isWhiteish(idx: number): boolean {
        const r = data[idx * 4];
        const g = data[idx * 4 + 1];
        const b = data[idx * 4 + 2];
        const a = data[idx * 4 + 3];
        if (a < 10) return true;
        return r > 255 - tol && g > 255 - tol && b > 255 - tol;
      }

      for (const seed of seeds) {
        if (!visited[seed] && isWhiteish(seed)) {
          queue.push(seed);
          visited[seed] = 1;
        }
      }

      while (queue.length > 0) {
        const idx = queue.pop()!;
        const x = idx % canvas.width;
        const y = Math.floor(idx / canvas.width);
        data[idx * 4 + 3] = 0;

        const neighbors = [
          y > 0 ? idx - canvas.width : -1,
          y < canvas.height - 1 ? idx + canvas.width : -1,
          x > 0 ? idx - 1 : -1,
          x < canvas.width - 1 ? idx + 1 : -1,
        ];

        for (const n of neighbors) {
          if (n >= 0 && !visited[n] && isWhiteish(n)) {
            visited[n] = 1;
            queue.push(n);
          }
        }
      }

      const visited2 = new Uint8Array(visited);

      for (let i = 0; i < canvas.width * canvas.height; i++) {
        if (!visited2[i] && isWhiteish(i)) {
          const region: number[] = [];
          const localQueue = [i];
          visited2[i] = 1;
          let touchesBoundary = false;

          while (localQueue.length > 0) {
            const idx = localQueue.pop()!;
            region.push(idx);
            const x = idx % canvas.width;
            const y = Math.floor(idx / canvas.width);

            if (x === 0 || x === canvas.width - 1 || y === 0 || y === canvas.height - 1) {
              touchesBoundary = true;
            }

            const neighbors = [
              y > 0 ? idx - canvas.width : -1,
              y < canvas.height - 1 ? idx + canvas.width : -1,
              x > 0 ? idx - 1 : -1,
              x < canvas.width - 1 ? idx + 1 : -1,
            ];

            for (const n of neighbors) {
              if (n >= 0 && !visited2[n] && isWhiteish(n)) {
                visited2[n] = 1;
                localQueue.push(n);
              }
            }
          }

          if (!touchesBoundary) {
            for (const px of region) {
              data[px * 4 + 3] = 0;
            }
          }
        }
      }

      ctx.putImageData(imageData, 0, 0);
      setDownloadUrl(canvas.toDataURL("image/png"));
    };

    img.src = imageSrc;
  }

  const checkerboard = {
    backgroundImage:
      "linear-gradient(45deg, #ccc 25%, transparent 25%), linear-gradient(-45deg, #ccc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #ccc 75%), linear-gradient(-45deg, transparent 75%, #ccc 75%)",
    backgroundSize: "20px 20px",
    backgroundPosition: "0 0, 0 10px, 10px -10px, -10px 0px",
    backgroundColor: "#fff",
  };

  return (
    <div className="flex flex-col items-center gap-6 p-8 bg-gray-100 min-h-screen">
      <h1 className="text-gray-800">Suppression des zones blanches</h1>

      {/* Upload zone */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        className="w-full max-w-md"
      >
        <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-gray-400 rounded-xl cursor-pointer bg-white hover:bg-gray-50 transition-colors gap-2">
          <span className="text-gray-500 text-sm">
            {imageSrc ? "Changer d'image" : "Glisser une image ou cliquer pour charger"}
          </span>
          <span className="text-xs text-gray-400">PNG, JPG, WEBP…</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleInputChange}
          />
        </label>
      </div>

      {/* Tolerance slider — affiché seulement si image chargée */}
      {imageSrc && (
        <div className="flex items-center gap-4">
          <label className="text-gray-700 text-sm">
            Tolérance : <strong>{tolerance}</strong>
          </label>
          <input
            type="range"
            min={5}
            max={80}
            value={tolerance}
            onChange={(e) => setTolerance(Number(e.target.value))}
            className="w-48"
          />
        </div>
      )}

      {/* Previews */}
      {imageSrc && (
        <div className="flex gap-8 items-start flex-wrap justify-center">
          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-gray-500">Original</p>
            <div className="bg-white rounded-xl p-4 shadow">
              <img src={imageSrc} alt="Original" className="w-48 h-48 object-contain" />
            </div>
          </div>

          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-gray-500">Traité (fond transparent)</p>
            <div className="rounded-xl p-4 shadow" style={checkerboard}>
              <canvas ref={canvasRef} className="w-48 h-48 object-contain" />
            </div>
          </div>

          <div className="flex flex-col items-center gap-2">
            <p className="text-sm text-gray-500">Sur fond sombre</p>
            <div className="bg-gray-800 rounded-xl p-4 shadow">
              {downloadUrl && (
                <img
                  src={downloadUrl}
                  alt="Sur fond sombre"
                  className="w-48 h-48 object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {downloadUrl && (
        <a
          href={downloadUrl}
          download={fileName || "image-sans-blanc.png"}
          className="mt-2 px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
        >
          Télécharger le PNG
        </a>
      )}
    </div>
  );
}
