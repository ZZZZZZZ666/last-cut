"""Builds the project's content from the files already in the repo (no downloads).

Run headless from the unreal/ folder:
  UnrealEditor-Cmd.exe LastCut.uproject -run=pythonscript -script="<abs path>/Scripts/setup_project.py"

Creates under /Game/LastCut:
  Textures/  Poly Haven CC0 surface sets from dist/assets/materials
  Materials/ M_LC_Surface (world-aligned), M_LC_Sign, M_LC_Glass and the MI_LC_* instances ALCWorld uses
  Signs/     PNGs from Scripts/make_signs.ps1
  UI/        phone icons and character illustrations
  Furniture/ SM_<name> from dist/assets/furniture/*.glb (Poly Haven CC0, Nanite)
  Cars/ SM_OldSedan from SourceArt/Cars/1980s-boxy-sedan_black.glb (mint.gg, CC0)
  People/    SK_f14, SK_m07, SK_m10, SK_m14 and A_f_idle, A_m_idle (Microsoft Rocketbox, MIT)
and the map /Game/Maps/WutongLane with one LCWorld actor.
Existing assets are kept, so the script can be re-run to fill gaps. Set LASTCUT_FORCE=1 to rebuild materials.
"""
import os
import pathlib
import unreal

UNREAL = pathlib.Path(__file__).resolve().parents[1]
REPO = UNREAL.parent
ASSETS = REPO / "dist" / "assets"
ROOT = "/Game/LastCut"
FORCE = os.environ.get("LASTCUT_FORCE") == "1"

tools = unreal.AssetToolsHelpers.get_asset_tools()
eal = unreal.EditorAssetLibrary
mel = unreal.MaterialEditingLibrary
report = []


def log(msg):
    unreal.log("[LastCut] " + msg)
    report.append(msg)


def exists(path):
    return eal.does_asset_exist(path)


def import_tasks(files, dest, options_factory=None):
    tasks, keep = [], []
    for f in files:
        t = unreal.AssetImportTask()
        t.set_editor_property("filename", str(f))
        t.set_editor_property("destination_path", dest)
        t.set_editor_property("automated", True)
        t.set_editor_property("replace_existing", True)
        t.set_editor_property("save", True)
        if options_factory:
            opts, pipe = options_factory(f)
            keep.append(pipe)
            t.set_editor_property("options", opts)
        tasks.append(t)
    if tasks:
        tools.import_asset_tasks(tasks)
    out = []
    for t in tasks:
        paths = list(t.get_editor_property("imported_object_paths") or [])
        out.append(paths)
    return out


# ---------------------------------------------------------------- textures

def import_textures():
    sets = {}
    files = []
    for f in sorted((ASSETS / "materials").glob("*.jpg")):
        name = f.stem
        if not exists(f"{ROOT}/Textures/{name}"):
            files.append(f)
    import_tasks(files, f"{ROOT}/Textures")
    for f in sorted((ASSETS / "materials").glob("*.jpg")):
        tex = eal.load_asset(f"{ROOT}/Textures/{f.stem}")
        if not tex:
            log(f"missing texture {f.stem}")
            continue
        if f.stem.endswith("_nor"):
            tex.set_editor_property("srgb", False)
            tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
            tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_WORLD_NORMAL_MAP)
        elif f.stem.endswith("_rough"):
            tex.set_editor_property("srgb", False)
            tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_MASKS)
        else:
            tex.set_editor_property("srgb", True)
            tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_DEFAULT)
        eal.save_loaded_asset(tex, False)
    log("textures ready")

    gen = UNREAL / "SourceArt" / "Generated"
    signs = [f for f in sorted(gen.glob("*.png")) if FORCE or not exists(f"{ROOT}/Signs/{f.stem}")]
    import_tasks(signs, f"{ROOT}/Signs")
    for f in sorted(gen.glob("*.png")):
        tex = eal.load_asset(f"{ROOT}/Signs/{f.stem}")
        if not tex:
            log(f"missing sign {f.stem}")
            continue
        if f.stem == "T_LC_WhiteLinear":
            tex.set_editor_property("srgb", False)
            tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_MASKS)
        else:
            tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_WORLD)
        eal.save_loaded_asset(tex, False)
    log(f"signs ready ({len(list(gen.glob('*.png')))})")

    ui = list((UNREAL / "SourceArt" / "UI").glob("*.png"))
    for n in ("aunt", "chen", "zhou", "campaign"):
        ui.append(ASSETS / "illustrations" / f"{n}.png")
    pending = [f for f in ui if not exists(f"{ROOT}/UI/{ui_name(f)}")]
    for f in pending:
        # Illustrations get the T_ prefix the HUD looks for.
        res = import_tasks([f], f"{ROOT}/UI")
        target = f"{ROOT}/UI/{ui_name(f)}"
        for p in res[0]:
            asset = p.split(".")[0]
            if asset != target and exists(asset):
                eal.rename_asset(asset, target)
    for f in ui:
        tex = eal.load_asset(f"{ROOT}/UI/{ui_name(f)}")
        if not tex:
            log(f"missing ui image {ui_name(f)}")
            continue
        tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_UI)
        tex.set_editor_property("mip_gen_settings", unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
        tex.set_editor_property("never_stream", True)
        eal.save_loaded_asset(tex, False)
    log(f"ui images ready ({len(ui)})")


def ui_name(f):
    stem = f.stem.replace("-", "_")
    return stem if stem.startswith("T_") else "T_" + stem


# ---------------------------------------------------------------- materials

def new_material(name):
    path = f"{ROOT}/Materials/{name}"
    if exists(path):
        if not FORCE:
            return None
        eal.delete_asset(path)
    return tools.create_asset(name, f"{ROOT}/Materials", unreal.Material, unreal.MaterialFactoryNew())


def engine(path):
    obj = unreal.load_object(None, path)
    if not obj:
        log(f"engine asset missing: {path}")
    return obj


def expr(mat, cls, x, y):
    return mel.create_material_expression(mat, cls, x, y)


def scalar(mat, name, value, x, y):
    e = expr(mat, unreal.MaterialExpressionScalarParameter, x, y)
    e.set_editor_property("parameter_name", name)
    e.set_editor_property("default_value", value)
    return e


def vector(mat, name, value, x, y):
    e = expr(mat, unreal.MaterialExpressionVectorParameter, x, y)
    e.set_editor_property("parameter_name", name)
    e.set_editor_property("default_value", unreal.LinearColor(*value))
    return e


def tex_param(mat, name, texture, sampler, x, y):
    e = expr(mat, unreal.MaterialExpressionTextureSampleParameter2D, x, y)
    e.set_editor_property("parameter_name", name)
    e.set_editor_property("texture", texture)
    e.set_editor_property("sampler_type", sampler)
    return e


def link(a, a_out, b, b_in):
    if not mel.connect_material_expressions(a, a_out, b, b_in):
        log(f"could not link {a.get_name()}.{a_out} -> {b.get_name()}.{b_in}")


def build_surface():
    mat = new_material("M_LC_Surface")
    if not mat:
        return
    white = engine("/Engine/EngineResources/WhiteSquareTexture.WhiteSquareTexture")
    flat = engine("/Engine/EngineMaterials/DefaultNormal.DefaultNormal")
    white_lin = eal.load_asset(f"{ROOT}/Signs/T_LC_WhiteLinear")

    wp = expr(mat, unreal.MaterialExpressionWorldPosition, -1400, 0)
    nrm = expr(mat, unreal.MaterialExpressionVertexNormalWS, -1400, 120)
    tile = scalar(mat, "Tile", 2.0, -1400, 240)
    uv = expr(mat, unreal.MaterialExpressionCustom, -1100, 100)
    uv.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT2)
    uv.set_editor_property("description", "BoxUV")
    # Box projection: pick the face's dominant axis so walls, floors and blocks tile with real-world size.
    uv.set_editor_property("code", (
        "float3 a = abs(N);\n"
        "float3 p = WP / max(Tile * 100.0, 1.0);\n"
        "if (a.z >= a.x && a.z >= a.y) return p.xy;\n"
        "if (a.x >= a.y) return float2(p.y, -p.z);\n"
        "return float2(p.x, -p.z);"))
    inputs = []
    for n in ("WP", "N", "Tile"):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", n)
        inputs.append(ci)
    uv.set_editor_property("inputs", inputs)
    link(wp, "", uv, "WP")
    link(nrm, "", uv, "N")
    link(tile, "", uv, "Tile")

    base = tex_param(mat, "BaseTex", white, unreal.MaterialSamplerType.SAMPLERTYPE_COLOR, -800, -200)
    normal = tex_param(mat, "NormalTex", flat, unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL, -800, 100)
    rough = tex_param(mat, "RoughTex", white_lin, unreal.MaterialSamplerType.SAMPLERTYPE_MASKS, -800, 400)
    for t in (base, normal, rough):
        link(uv, "", t, "UVs")

    tint = vector(mat, "Tint", (1, 1, 1, 1), -800, -400)
    color = expr(mat, unreal.MaterialExpressionMultiply, -450, -300)
    link(tint, "", color, "A")
    link(base, "RGB", color, "B")
    mel.connect_material_property(color, "", unreal.MaterialProperty.MP_BASE_COLOR)

    flat3 = expr(mat, unreal.MaterialExpressionConstant3Vector, -800, 250)
    flat3.set_editor_property("constant", unreal.LinearColor(0, 0, 1, 1))
    nstr = scalar(mat, "NormalStrength", 0.8, -800, 320)
    nl = expr(mat, unreal.MaterialExpressionLinearInterpolate, -450, 100)
    link(flat3, "", nl, "A")
    link(normal, "RGB", nl, "B")
    link(nstr, "", nl, "Alpha")
    mel.connect_material_property(nl, "", unreal.MaterialProperty.MP_NORMAL)

    r = scalar(mat, "Roughness", 0.6, -800, 600)
    tr = scalar(mat, "TexRough", 0.0, -800, 680)
    rl = expr(mat, unreal.MaterialExpressionLinearInterpolate, -450, 450)
    link(r, "", rl, "A")
    link(rough, "R", rl, "B")
    link(tr, "", rl, "Alpha")
    mel.connect_material_property(rl, "", unreal.MaterialProperty.MP_ROUGHNESS)

    m = scalar(mat, "Metallic", 0.0, -450, 650)
    mel.connect_material_property(m, "", unreal.MaterialProperty.MP_METALLIC)

    em = scalar(mat, "Emissive", 0.0, -800, -500)
    emc = expr(mat, unreal.MaterialExpressionMultiply, -300, -500)
    link(color, "", emc, "A")
    link(em, "", emc, "B")
    mel.connect_material_property(emc, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)

    mel.recompile_material(mat)
    eal.save_loaded_asset(mat, False)
    log("M_LC_Surface built")


def build_sign():
    mat = new_material("M_LC_Sign")
    if not mat:
        return
    white = engine("/Engine/EngineResources/WhiteSquareTexture.WhiteSquareTexture")
    base = tex_param(mat, "BaseTex", white, unreal.MaterialSamplerType.SAMPLERTYPE_COLOR, -700, 0)
    mel.connect_material_property(base, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)
    r = scalar(mat, "Roughness", 0.55, -500, 250)
    mel.connect_material_property(r, "", unreal.MaterialProperty.MP_ROUGHNESS)
    em = scalar(mat, "Emissive", 0.0, -700, 300)
    emc = expr(mat, unreal.MaterialExpressionMultiply, -350, 300)
    link(base, "RGB", emc, "A")
    link(em, "", emc, "B")
    mel.connect_material_property(emc, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    mel.recompile_material(mat)
    eal.save_loaded_asset(mat, False)
    log("M_LC_Sign built")


def build_glass():
    mat = new_material("M_LC_Glass")
    if not mat:
        return
    mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
    mat.set_editor_property("two_sided", True)
    mat.set_editor_property("translucency_lighting_mode", unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
    tint = vector(mat, "Tint", (0.8, 0.88, 0.92, 1), -600, 0)
    mel.connect_material_property(tint, "", unreal.MaterialProperty.MP_BASE_COLOR)
    op = scalar(mat, "Opacity", 0.18, -600, 200)
    mel.connect_material_property(op, "", unreal.MaterialProperty.MP_OPACITY)
    r = scalar(mat, "Roughness", 0.04, -600, 300)
    mel.connect_material_property(r, "", unreal.MaterialProperty.MP_ROUGHNESS)
    m = scalar(mat, "Metallic", 0.0, -600, 400)
    mel.connect_material_property(m, "", unreal.MaterialProperty.MP_METALLIC)
    em = scalar(mat, "Emissive", 0.0, -600, 500)
    emc = expr(mat, unreal.MaterialExpressionMultiply, -300, 500)
    link(tint, "", emc, "A")
    link(em, "", emc, "B")
    mel.connect_material_property(emc, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    mel.recompile_material(mat)
    eal.save_loaded_asset(mat, False)
    log("M_LC_Glass built")


def build_character(name, masked):
    path = f"{ROOT}/Materials/{name}"
    if exists(path) and not FORCE:
        mat = eal.load_asset(path)
        if not mat.get_editor_property("used_with_skeletal_mesh"):
            mat.set_editor_property("used_with_skeletal_mesh", True)
            mel.recompile_material(mat)
            eal.save_loaded_asset(mat, False)
            log(f"{name}: flagged for skeletal meshes")
        return
    mat = new_material(name)
    if not mat:
        return
    mat.set_editor_property("used_with_skeletal_mesh", True)
    white = engine("/Engine/EngineResources/WhiteSquareTexture.WhiteSquareTexture")
    flat = engine("/Engine/EngineMaterials/DefaultNormal.DefaultNormal")
    if masked:
        mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_MASKED)
        mat.set_editor_property("two_sided", True)
        mat.set_editor_property("opacity_mask_clip_value", 0.4)
    base = tex_param(mat, "BaseTex", white, unreal.MaterialSamplerType.SAMPLERTYPE_COLOR, -700, -100)
    mel.connect_material_property(base, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)
    if masked:
        mel.connect_material_property(base, "A", unreal.MaterialProperty.MP_OPACITY_MASK)
    else:
        normal = tex_param(mat, "NormalTex", flat, unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL, -700, 200)
        mel.connect_material_property(normal, "RGB", unreal.MaterialProperty.MP_NORMAL)
    r = scalar(mat, "Roughness", 0.7, -400, 400)
    mel.connect_material_property(r, "", unreal.MaterialProperty.MP_ROUGHNESS)
    sp = scalar(mat, "Specular", 0.4, -400, 480)
    mel.connect_material_property(sp, "", unreal.MaterialProperty.MP_SPECULAR)
    mel.recompile_material(mat)
    eal.save_loaded_asset(mat, False)
    log(f"{name} built")


def fix_people_materials():
    """The glTF importer's materials for Rocketbox come out broken (AlphaMode); give each slot a plain PBR instance."""
    for stem in ("f14", "m07", "m10", "m14"):
        sk = eal.load_asset(f"{ROOT}/People/SK_{stem}")
        if not sk:
            continue
        folder = f"{ROOT}/People/{stem}"
        slots = list(sk.get_editor_property("materials"))
        changed = False
        for i, slot in enumerate(slots):
            name = str(slot.get_editor_property("material_slot_name"))
            src = slot.get_editor_property("material_interface")
            src_name = src.get_name() if src else name
            if src_name.startswith("MI_LC_"):
                continue
            base_name = src_name
            masked = base_name.endswith("opacity")
            color = eal.load_asset(f"{folder}/{base_name}_color_{'png' if masked else 'jpg'}")
            normal = None if masked else eal.load_asset(f"{folder}/{base_name}_normal_jpg")
            if not color:
                log(f"{stem}: no texture for slot {name} ({base_name})")
                continue
            if normal:
                normal.set_editor_property("srgb", False)
                normal.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
                eal.save_loaded_asset(normal, False)
            mi_name = f"MI_LC_{base_name}"
            mi_path = f"{folder}/{mi_name}"
            if exists(mi_path):
                eal.delete_asset(mi_path)
            mi = tools.create_asset(mi_name, folder, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
            mel.set_material_instance_parent(mi, eal.load_asset(f"{ROOT}/Materials/{'M_LC_CharacterMasked' if masked else 'M_LC_Character'}"))
            mel.set_material_instance_texture_parameter_value(mi, "BaseTex", color)
            if normal:
                mel.set_material_instance_texture_parameter_value(mi, "NormalTex", normal)
            mel.set_material_instance_scalar_parameter_value(mi, "Roughness", 0.62 if "head" in base_name else 0.85)
            eal.save_loaded_asset(mi, False)
            slot.set_editor_property("material_interface", mi)
            slots[i] = slot
            changed = True
        if changed:
            sk.set_editor_property("materials", slots)
            eal.save_loaded_asset(sk, False)
            log(f"SK_{stem}: materials replaced")


# name: (parent, texture set or None, tile metres, texture roughness weight)
INSTANCES = {
    "MI_LC_wood": ("M_LC_Surface", "laminate_floor_02", 1.6, 0.7),
    "MI_LC_grain": ("M_LC_Surface", "laminate_floor_02", 0.8, 0.6),
    "MI_LC_plaster": ("M_LC_Surface", "painted_plaster_wall", 2.5, 0.6),
    "MI_LC_facade": ("M_LC_Surface", "plastered_wall", 3.0, 0.7),
    "MI_LC_paving": ("M_LC_Surface", "concrete_pavement", 2.0, 0.8),
    "MI_LC_asphalt": ("M_LC_Surface", "asphalt_04", 4.0, 0.8),
    "MI_LC_brick": ("M_LC_Surface", "red_brick", 1.6, 0.8),
    "MI_LC_bark": ("M_LC_Surface", "bark_brown_02", 1.0, 0.8),
    "MI_LC_fabric": ("M_LC_Surface", "denmin_fabric_02", 0.5, 0.7),
    "MI_LC_plain": ("M_LC_Surface", None, 1.0, 0.0),
    "MI_LC_glass": ("M_LC_Glass", None, 1.0, 0.0),
    "MI_LC_sign": ("M_LC_Sign", None, 1.0, 0.0),
}


def build_instances():
    for name, (parent, tex, tile, tex_rough) in INSTANCES.items():
        path = f"{ROOT}/Materials/{name}"
        if exists(path):
            if not FORCE:
                continue
            eal.delete_asset(path)
        mi = tools.create_asset(name, f"{ROOT}/Materials", unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
        mel.set_material_instance_parent(mi, eal.load_asset(f"{ROOT}/Materials/{parent}"))
        if parent == "M_LC_Surface":
            mel.set_material_instance_scalar_parameter_value(mi, "Tile", tile)
            mel.set_material_instance_scalar_parameter_value(mi, "TexRough", tex_rough)
            if tex:
                for param, suffix in (("BaseTex", "diff"), ("NormalTex", "nor"), ("RoughTex", "rough")):
                    t = eal.load_asset(f"{ROOT}/Textures/{tex}_{suffix}")
                    if t:
                        mel.set_material_instance_texture_parameter_value(mi, param, t)
                    else:
                        log(f"{name}: missing {tex}_{suffix}")
        eal.save_loaded_asset(mi, False)
    log("material instances ready")


# ---------------------------------------------------------------- models

def static_pipeline(_f):
    p = unreal.InterchangeGenericAssetsPipeline()
    p.common_meshes_properties.set_editor_property("force_all_mesh_as_type", unreal.InterchangeForceMeshType.IFMT_STATIC_MESH)
    p.mesh_pipeline.set_editor_property("combine_static_meshes_behavior", unreal.InterchangeCombineStaticMeshesBehavior.ALL)
    p.mesh_pipeline.set_editor_property("build_nanite", True)
    p.mesh_pipeline.set_editor_property("import_skeletal_meshes", False)
    p.animation_pipeline.set_editor_property("import_animations", False)
    stack = unreal.InterchangePipelineStackOverride()
    stack.add_pipeline(p)
    return stack, p


def first_of(paths, cls):
    for p in paths:
        a = eal.load_asset(p.split(".")[0])
        if a and isinstance(a, cls):
            return a
    return None


def import_furniture():
    # Copies made by Scripts/prepare_models.py (webp textures re-encoded as PNG).
    for f in sorted((UNREAL / "SourceArt" / "Furniture").glob("*.glb")):
        target = f"{ROOT}/Furniture/SM_{f.stem}"
        if exists(target):
            continue
        res = import_tasks([f], f"{ROOT}/Furniture/{f.stem}", static_pipeline)[0]
        mesh = first_of(res, unreal.StaticMesh)
        if not mesh:
            log(f"furniture {f.stem}: no static mesh imported ({res})")
            continue
        eal.rename_asset(mesh.get_path_name().split(".")[0], target)
        log(f"furniture {f.stem} -> SM_{f.stem}")


def skeletal_pipeline(skeleton=None, anim_only=False):
    def make(_f):
        p = unreal.InterchangeGenericAssetsPipeline()
        p.common_meshes_properties.set_editor_property("force_all_mesh_as_type", unreal.InterchangeForceMeshType.IFMT_SKELETAL_MESH)
        p.mesh_pipeline.set_editor_property("import_static_meshes", False)
        p.mesh_pipeline.set_editor_property("import_skeletal_meshes", not anim_only)
        p.animation_pipeline.set_editor_property("import_animations", anim_only)
        common = p.common_skeletal_meshes_and_animations_properties
        common.set_editor_property("import_only_animations", anim_only)
        if skeleton:
            common.set_editor_property("skeleton", skeleton)
        if anim_only:
            p.material_pipeline.set_editor_property("import_materials", False)
        stack = unreal.InterchangePipelineStackOverride()
        stack.add_pipeline(p)
        return stack, p
    return make


def import_person(stem, skeleton=None):
    target = f"{ROOT}/People/SK_{stem}"
    if exists(target):
        return eal.load_asset(target)
    res = import_tasks([ASSETS / "people" / f"{stem}.glb"], f"{ROOT}/People/{stem}", skeletal_pipeline(skeleton))[0]
    mesh = first_of(res, unreal.SkeletalMesh)
    if not mesh:
        log(f"person {stem}: no skeletal mesh imported ({res})")
        return None
    eal.rename_asset(mesh.get_path_name().split(".")[0], target)
    log(f"person {stem} -> SK_{stem}")
    return eal.load_asset(target)


def import_anim(stem, target_name, skeleton):
    # stem_idle.glb: the mesh with its idle clip merged in by Scripts/prepare_models.py.
    target = f"{ROOT}/People/{target_name}"
    if exists(target) or not skeleton:
        return
    stem = f"{stem}_idle"
    res = import_tasks([UNREAL / "SourceArt" / "People" / f"{stem}.glb"], f"{ROOT}/People/{stem}", skeletal_pipeline(skeleton, True))[0]
    anim = first_of(res, unreal.AnimSequence)
    if not anim:
        # Some files bring the mesh along; look in the folder for the sequence.
        for p in eal.list_assets(f"{ROOT}/People/{stem}", recursive=True):
            a = eal.load_asset(p.split(".")[0])
            if isinstance(a, unreal.AnimSequence):
                anim = a
                break
    if not anim:
        log(f"anim {stem}: nothing imported ({res})")
        return
    eal.rename_asset(anim.get_path_name().split(".")[0], target)
    log(f"anim {stem} -> {target_name}")


def import_people():
    f14 = import_person("f14")
    m07 = import_person("m07")
    male = m07.get_editor_property("skeleton") if m07 else None
    import_person("m10", male)
    import_person("m14", male)
    if f14:
        import_anim("f14", "A_f_idle", f14.get_editor_property("skeleton"))
    import_anim("m07", "A_m_idle", male)


# ---------------------------------------------------------------- map

def build_map():
    path = "/Game/Maps/WutongLane"
    if exists(path) and not FORCE:
        log("map exists")
        return
    world = unreal.EditorLoadingAndSavingUtils.new_blank_map(False)
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    actor = actors.spawn_actor_from_class(unreal.LCWorld, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
    if not actor:
        log("could not place LCWorld; the game mode will spawn one at start")
    ok = unreal.EditorLoadingAndSavingUtils.save_map(world, path)
    log(f"map saved: {ok}")


def import_cars():
    # Parked car: "1980s Boxy Sedan" (mint.gg free-3d-models, CC0), body recoloured black by Scripts/recolor_car.py.
    src = UNREAL / "SourceArt" / "Cars" / "1980s-boxy-sedan_black.glb"
    target = f"{ROOT}/Cars/SM_OldSedan"
    if exists(target) or not src.exists():
        return
    res = import_tasks([src], f"{ROOT}/Cars/OldSedan", static_pipeline)[0]
    mesh = first_of(res, unreal.StaticMesh)
    if not mesh:
        log(f"car: no static mesh imported ({res})")
        return
    eal.rename_asset(mesh.get_path_name().split(".")[0], target)
    b = mesh.get_bounding_box()
    log(f"car -> SM_OldSedan bounds min {b.min} max {b.max}")


def main():
    steps = (import_textures, build_surface, build_sign, build_glass, lambda: build_character("M_LC_Character", False),
             lambda: build_character("M_LC_CharacterMasked", True), build_instances, import_furniture, import_cars, import_people,
             fix_people_materials, build_map)
    only = os.environ.get("LASTCUT_ONLY", "")
    for step in steps:
        if only and getattr(step, "__name__", "") not in only.split(",") and step.__name__ != "<lambda>":
            continue
        try:
            step()
        except Exception as e:  # keep going so one failure does not hide the rest
            log(f"{getattr(step, '__name__', 'step')} failed: {e!r}")
    out = UNREAL / "Saved" / "setup_report.txt"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(report), encoding="utf-8")


main()
