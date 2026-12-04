"""Validate the Flow Town prop manifests and floor tiles. Requires Pillow."""

import json
from pathlib import Path
from statistics import median
from struct import iter_unpack

from PIL import Image, ImageChops, ImageFilter


ART = Path(__file__).resolve().parents[1]
ROOM_ITEMS = {
    "data": set("shelf_docs shelf_code shelf_config shelf_i18n shelf_proto shelf_events shelf_logs cart".split()),
    "gate": {"guard_desk", "mailbox"},
    "queue": {"rail"},
    "common": {"drone", "station_sign"},
    "unity": set("dev_desk team_desk chair whiteboard vr_pad headset_stand camera photo_slot plant plate".split()),
    "human": set("standing_desk user_chair tray_green tray_orange tray_pink tray_purple can".split()),
    "feishu": {"col_desk_a", "col_desk_b"},
    "plan": {"command_desk", "pick_table", "expert_desk", "expert_chair", "cushion", "inbox", "blueprints"},
    "lounge": {"sofa", "bench", "tea_table", "coffee_machine"},
    "lab": {"account_pool", "server_gm", "client_gm", "env_rack", "probe_desk"},
    "review": {"review_desk"},
    "dock": {"branch_shelf", "ai_reviewer", "bin_fix", "bin_skip", "bin_user", "packer"},
    "master": {"vault_door", "vault_door_open", "crate"},
    "archive": {"file_cabinet", "archive_row"},
    "receipt": {"receipt_counter", "receipt_window"},
}
TILE_NAMES = ("mint_mat", "esd_blue", "peach_carpet", "corridor", "feishu_floor", "plan_floor", "lounge_floor", "data_floor", "gate_floor", "queue_floor")
TILE_NAMES += ("lab_floor", "review_floor", "dock_floor")
TILE_NAMES += ("master_floor", "archive_floor", "receipt_floor")
MIN_PADDING = 4
MAX_SEAM_DELTA = 6
MAX_OUTLINE_RATIO = 1.5


def pale_fringe(image):
    """Find suspect pale pixels against a darker opaque outline, including hole edges."""
    alpha = image.getchannel("A")
    near_transparency = alpha.point(lambda value: 255 if value == 0 else 0)
    near_transparency = near_transparency.filter(ImageFilter.MaxFilter(3))
    gray = image.convert("L")
    opaque_gray = Image.composite(gray, Image.new("L", image.size, 255),
                                  alpha.point(lambda value: 255 if value >= 230 else 0))
    dark_nearby = opaque_gray.filter(ImageFilter.MinFilter(5))
    return sum(
        16 <= opacity < 230 and near and min(red, green, blue) >= 192
        and max(red, green, blue) - min(red, green, blue) <= 45 and dark <= 135
        for (red, green, blue, opacity), near, dark in zip(
            iter_unpack("4B", image.tobytes()), near_transparency.tobytes(),
            dark_nearby.tobytes()
        )
    )


def off_palette_fringe(image):
    """Find detached alpha specks and partial-alpha colors outside nearby opaque RGB."""
    alpha = image.getchannel("A")
    opaque = alpha.point(lambda value: 255 if value >= 230 else 0)
    near_opaque = opaque.filter(ImageFilter.MaxFilter(5)).tobytes()
    low_bounds, high_bounds = [], []
    for channel in image.split()[:3]:
        low_edge = Image.composite(channel, Image.new("L", image.size, 255), opaque)
        high_edge = Image.composite(channel, Image.new("L", image.size, 0), opaque)
        low_bounds.append(low_edge.filter(ImageFilter.MinFilter(5)).tobytes())
        high_bounds.append(high_edge.filter(ImageFilter.MaxFilter(5)).tobytes())

    detached = 0
    unmatched = 0
    for index, (red, green, blue, opacity) in enumerate(iter_unpack("4B", image.tobytes())):
        if not 12 <= opacity < 196:
            continue
        if not near_opaque[index]:
            detached += 1
        elif any(
            not low[index] - 48 <= value <= high[index] + 48
            for value, low, high in zip((red, green, blue), low_bounds, high_bounds)
        ):
            unmatched += 1
    return detached, unmatched


def outline_width(image):
    """Measure dark ink inward from locally straight parts of the outer silhouette."""
    width, height = image.size
    pixels = list(iter_unpack("4B", image.tobytes()))
    rows = [pixels[start:start + width] for start in range(0, len(pixels), width)]
    columns = list(zip(*rows))
    measurements = []

    for lines in (rows, columns):
        for reverse in (False, True):
            if reverse:
                lines = [line[::-1] for line in lines]
            edges = [
                next((index for index, pixel in enumerate(line) if pixel[3] >= 128), None)
                for line in lines
            ]
            for index in range(2, len(edges) - 2):
                neighbors = edges[index - 2:index + 3]
                if None in neighbors or max(neighbors) - min(neighbors) > 1:
                    continue
                start = edges[index]
                ink = 0.0
                for red, green, blue, alpha in lines[index][start:]:
                    if alpha < 128:
                        break
                    luma = (54 * red + 183 * green + 19 * blue) / 256
                    if luma > 104 or max(red, green, blue) - min(red, green, blue) > 52:
                        measurements.append(ink)
                        break
                    ink += alpha / 255
    return median(measurements) if len(measurements) >= 5 else None


def validate_outlines():
    widths = {}
    for room, names in ROOM_ITEMS.items():
        for name in sorted(names):
            label = f"{room}/{name}.png"
            try:
                with Image.open(ART / "props" / label) as source:
                    width = outline_width(source.convert("RGBA"))
            except OSError as error:
                print(f"FAIL Outline {label}: {error}")
                continue
            if not width:
                print(f"FAIL Outline {label}: insufficient straight ink samples")
                continue
            widths[label] = width
            print(f"Outline {label}: {width:.2f} px")

    if len(widths) != sum(len(names) for names in ROOM_ITEMS.values()):
        return False
    thinnest = min(widths, key=widths.get)
    thickest = max(widths, key=widths.get)
    ratio = widths[thickest] / widths[thinnest]
    okay = ratio <= MAX_OUTLINE_RATIO
    print(f"{'PASS' if okay else 'FAIL'} Outline ratio: "
          f"{widths[thickest]:.2f} px ({thickest}) / {widths[thinnest]:.2f} px "
          f"({thinnest}) = {ratio:.3f} (limit {MAX_OUTLINE_RATIO:g})")
    return okay


def validate_prop(directory, item):
    name = item["name"]
    file = item["file"]
    if file != f"{name}.png":
        print(f"FAIL {directory.name}/{name}: unexpected file {file}")
        return False

    with Image.open(directory / file) as source:
        has_alpha = "A" in source.getbands() or "transparency" in source.info
        image = source.convert("RGBA")

    width, height = image.size
    alpha = image.getchannel("A")
    box = alpha.getbbox()
    if box is None:
        print(f"FAIL {directory.name}/{file}: empty sprite")
        return False
    left, top, right, bottom = box
    padding = (left, top, width - right, height - bottom)
    corners = tuple(alpha.getpixel(point) for point in (
        (0, 0), (width - 1, 0), (0, height - 1), (width - 1, height - 1)
    ))
    anchor_x, anchor_y = item["anchor"]
    foot_width, foot_depth = item["foot"]
    fringe_count = pale_fringe(image)
    detached, unmatched = off_palette_fringe(image)
    okay = (
        has_alpha and [width, height] == item["size"] and not any(corners)
        and min(padding) >= MIN_PADDING and fringe_count == detached == unmatched == 0
        and 0 <= anchor_x < width and 0 <= anchor_y < height
        and foot_width > 0 and foot_depth >= 0
    )
    status = "PASS" if okay else "FAIL"
    print(f"{status} {directory.name}/{file}: size={image.size}, expected={item['size']}, "
          f"corner alpha={corners}, padding LTRB={padding}, pale fringe={fringe_count}, stray alpha={detached}, color residue={unmatched}")
    return okay


def validate_room(room, expected):
    directory = ART / "props" / room
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8-sig"))
    items = manifest["items"]
    names = {item["name"] for item in items}
    correct_header = manifest["room"] == room and manifest["cell"] == 128
    correct_names = names == expected and len(names) == len(items)
    print(f"{'PASS' if correct_header and correct_names else 'FAIL'} {room}/manifest.json: "
          f"{len(items)} items, missing={sorted(expected - names)}, extra={sorted(names - expected)}")
    results = [correct_header, correct_names]
    for item in items:
        try:
            results.append(validate_prop(directory, item))
        except (OSError, KeyError, TypeError, ValueError) as error:
            print(f"FAIL {directory.name}/{item.get('name', '?')}: {error}")
            results.append(False)
    return all(results)


def seam_delta(image, first, last):
    return max(high for _, high in ImageChops.difference(image.crop(first), image.crop(last)).getextrema())


def validate_tile(name):
    file = ART / "tiles" / f"{name}.png"
    with Image.open(file) as source:
        image = source.convert("RGB")
        opaque = source.convert("RGBA").getchannel("A").getextrema() == (255, 255)
    width, height = image.size
    horizontal = seam_delta(image, (0, 0, 1, height), (width - 1, 0, width, height))
    vertical = seam_delta(image, (0, 0, width, 1), (0, height - 1, width, height))
    okay = opaque and image.size == (256, 256) and max(horizontal, vertical) <= MAX_SEAM_DELTA
    print(f"{'PASS' if okay else 'FAIL'} tiles/{file.name}: size={image.size}, opaque={opaque}, "
          f"max RGB delta left/right={horizontal}, top/bottom={vertical}")
    return okay


def main():
    checks = [(validate_room, (room, items)) for room, items in ROOM_ITEMS.items()]
    checks.append((validate_outlines, ()))
    checks += [(validate_tile, (name,)) for name in TILE_NAMES]
    results = []
    for check, args in checks:
        try:
            results.append(check(*args))
        except (OSError, KeyError, TypeError, ValueError) as error:
            print(f"FAIL {args[0]}: {error}")
            results.append(False)
    print(f"Summary: {sum(results)}/{len(results)} groups passed.")
    return 0 if all(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
