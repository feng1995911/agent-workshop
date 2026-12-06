"""Validate one sprite manifest and its declared PNGs. Install Pillow before running."""

import argparse
import json
import math
from pathlib import Path

from PIL import Image, ImageFilter


POSES = ("stand", "walk_1", "walk_2", "sit", "act", "down", "melon")   # melon：门口的鲸娘吃瓜（彩蛋层）
EXPECTED_SIZE = (256, 256)
FOOT_ROW = 236
FOOT_TOLERANCE = 2
MAX_HEIGHT_SPREAD = 0.10
# Representative RGB samples just outside each generated sheet's visible alpha.
SOURCE_SWATCHES = {
    "lead": ("985838", "884838", "886868", "785858", "885848", "885838"),
    "play": ("887888", "886888", "988898", "786878", "987898"),
}


def hex_color(value):
    digits = value.removeprefix("#")
    if len(digits) != 6:
        raise argparse.ArgumentTypeError("expected a six-digit RGB color")
    try:
        return tuple(bytes.fromhex(digits))
    except ValueError as exc:
        raise argparse.ArgumentTypeError("expected a six-digit RGB color") from exc


def edge_colors(image, alpha):
    """Only count partially transparent pixels next to transparent space."""
    rgba = image.tobytes()
    edge = []
    for index, (opacity, neighborhood_min) in enumerate(
        zip(alpha.tobytes(), alpha.filter(ImageFilter.MinFilter(3)).tobytes())
    ):
        if 0 < opacity < 255 and neighborhood_min == 0:
            start = index * 4
            edge.append(rgba[start : start + 3])
    return edge


def color_matches(edge, colors, tolerance):
    return sum(
        any(
            all(abs(channel - target) <= tolerance for channel, target in zip(pixel, color))
            for color in colors
        )
        for pixel in edge
    )


def inspect_pose(path, colors, tolerance):
    with Image.open(path) as source:
        rgba = source.convert("RGBA")
        format_ok = source.format == "PNG"
    size_ok = rgba.size == EXPECTED_SIZE
    width, height = rgba.size
    alpha = rgba.getchannel("A")
    corners = [(0, 0), (width - 1, 0), (0, height - 1), (width - 1, height - 1)]
    corners_clear = all(alpha.getpixel(point) == 0 for point in corners)
    # Ignore faint antialiasing when measuring the visible body.
    bounds = alpha.point(lambda value: 255 if value >= 32 else 0).getbbox()
    if bounds is None:
        print(f"  {path.name}: FAIL (no visible sprite)")
        return False, None

    left, top, right, bottom = bounds
    foot = bottom - 1  # Row indices start at zero.
    foot_ok = abs(foot - FOOT_ROW) <= FOOT_TOLERANCE
    body_height = bottom - top
    edge = edge_colors(rgba, alpha)

    def ratio(targets):
        if not edge:
            return "n/a (no partial edge pixels)"
        count = color_matches(edge, targets, tolerance)
        return f"{count}/{len(edge)} ({count / len(edge):.2%})"

    result = format_ok and size_ok and corners_clear and foot_ok
    status = "PASS" if result else "FAIL"
    print(
        f"  {path.name}: {status} | {width}x{height} {('PNG' if format_ok else 'non-PNG')}"
        f" | corners {'clear' if corners_clear else 'FAIL'} | bottom y={foot}"
        f" | bounds {right - left}x{body_height}"
        f" | near white {ratio([(255, 255, 255)])}"
        f" | near background {ratio(colors) if colors else 'n/a (native alpha, no matte supplied)'}"
    )
    return result, (right - left, body_height)


def check(directory, colors, tolerance):
    manifest_path = directory / "manifest.json"
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as exc:
        print(f"{manifest_path}: FAIL ({exc})")
        return False

    if not isinstance(manifest, dict):
        print(f"{manifest_path}: FAIL (expected a JSON object)")
        return False

    scale = manifest.get("scale")
    flip_walk = manifest.get("flipWalk")
    declared_poses = manifest.get("poses")
    manifest_ok = (
        manifest.get("key") == directory.name
        and manifest.get("frame") == list(EXPECTED_SIZE)
        and manifest.get("footY") == FOOT_ROW
        and type(scale) in (int, float)
        and 0 < scale < math.inf
        and isinstance(flip_walk, bool)
        and isinstance(declared_poses, dict)
        and ("stand" in declared_poses or declared_poses == {"sit": "sit.png"})
        and all(pose in POSES and filename == f"{pose}.png" for pose, filename in declared_poses.items())
    )
    status = "PASS" if manifest_ok else "FAIL"
    print(f"{directory.name}/manifest.json: {status} (key, frame, footY, scale, flipWalk and pose names)")
    if not manifest_ok:
        return False
    if colors:
        swatches = ", ".join("#%02X%02X%02X" % color for color in colors)
        print(f"  Background swatches: {swatches} | RGB tolerance per channel: {tolerance}")

    passed = True
    frontal_heights = []
    side_heights = []
    for pose, filename in declared_poses.items():
        path = directory / filename
        try:
            pose_ok, bounds = inspect_pose(path, colors, tolerance)
        except (OSError, ValueError) as exc:
            print(f"  {filename}: FAIL ({exc})")
            pose_ok, bounds = False, None
        passed = passed and pose_ok
        if bounds is None:
            continue
        width, height = bounds
        if flip_walk and width > 236:
            print(f"  {filename}: FAIL (four-legged sprite exceeds 236px wide)")
            passed = False
        if pose != "down":
            heights = side_heights if flip_walk and pose in ("walk_1", "walk_2") else frontal_heights
            heights.append(height)

    for label, heights in (("Frontal", frontal_heights), ("Side walk", side_heights)):
        if len(heights) < 2:
            continue
        smallest, largest = min(heights), max(heights)
        spread = (largest - smallest) / largest
        spread_ok = spread <= MAX_HEIGHT_SPREAD
        print(f"  {label} height spread: {spread:.2%} ({smallest}-{largest}px), {'PASS' if spread_ok else 'FAIL'}")
        passed = passed and spread_ok
    return passed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path, help="character directory containing manifest.json")
    parser.add_argument(
        "--background", type=hex_color, action="append", default=[], metavar="RRGGBB",
        help="override the background reference swatches for the edge report (repeatable)",
    )
    parser.add_argument("--tolerance", type=int, default=18, help="RGB tolerance per channel (default: 18)")
    args = parser.parse_args()
    if not 0 <= args.tolerance <= 255:
        parser.error("--tolerance must be between 0 and 255")
    directory = args.directory.resolve()
    colors = args.background or [hex_color(value) for value in SOURCE_SWATCHES.get(directory.name, ())]
    return 0 if check(directory, colors, args.tolerance) else 1


if __name__ == "__main__":
    raise SystemExit(main())

