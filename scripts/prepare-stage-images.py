"""샘플 의류 누끼의 흰 테두리와 계단 현상을 줄여 public/media/stage 에 저장한다.

원본(public/media/capsule)은 건드리지 않는다. 가장자리 1px의 색을 안쪽 색으로 바꾸고,
2배로 키운 뒤 알파를 부드럽게 다듬는다. 해상도가 늘어나는 것은 아니다.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

SRC = Path(__file__).resolve().parent.parent / "public/media/capsule"
OUT = Path(__file__).resolve().parent.parent / "public/media/stage"
OUT.mkdir(parents=True, exist_ok=True)


def prepare(path: Path) -> None:
    im = Image.open(path).convert("RGBA")
    alpha = im.getchannel("A")
    inner = alpha.filter(ImageFilter.MinFilter(3))  # 가장자리 1px 안쪽
    rgb = np.asarray(im.convert("RGB"), dtype=np.float32)
    inner_mask = np.asarray(inner, dtype=np.float32) / 255.0

    # 안쪽 색을 바깥으로 번지게 해서 가장자리 픽셀의 흰 물을 덮는다.
    weighted = Image.fromarray((rgb * inner_mask[..., None]).astype(np.uint8))
    spread = np.asarray(weighted.filter(ImageFilter.GaussianBlur(2.2)), dtype=np.float32)
    weight = np.asarray(
        Image.fromarray((inner_mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2)),
        dtype=np.float32,
    ) / 255.0
    fill = np.where(weight[..., None] > 0.02, spread / np.maximum(weight[..., None], 0.02), rgb)
    clean = np.where(inner_mask[..., None] > 0.5, rgb, np.clip(fill, 0, 255))

    size = (im.width * 2, im.height * 2)
    colour = Image.fromarray(clean.astype(np.uint8)).resize(size, Image.LANCZOS)
    # 계단진 1px 윤곽을 넓게 흐린 뒤 다시 좁혀 매끈한 선으로 만든다.
    soft = alpha.resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(2.4))
    edge = np.asarray(soft, dtype=np.float32) / 255.0
    edge = np.clip((edge - 0.4) / 0.2, 0, 1)
    colour.putalpha(Image.fromarray((edge * 255).astype(np.uint8)))
    colour.save(OUT / path.name, "WEBP", quality=92, method=6)


for source in sorted(SRC.glob("*.webp")):
    prepare(source)
    print(source.name)
