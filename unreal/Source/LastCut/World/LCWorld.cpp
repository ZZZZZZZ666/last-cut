#include "LCWorld.h"
#include "Components/StaticMeshComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/PostProcessComponent.h"
#include "Components/BoxComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/Texture2D.h"
#include "Animation/AnimSequence.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "EngineUtils.h"
#include "Engine/World.h"

using namespace LC;

namespace
{
	const TCHAR* Root = TEXT("/Game/LastCut");

	template <typename T> T* LoadAsset(const FString& Path)
	{
		return LoadObject<T>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);
	}

	FLinearColor Hex(const FString& H)
	{
		return FLinearColor::FromSRGBColor(FColor::FromHex(H));
	}

	// Material families: parent instance created by Scripts/setup_project.py, and its roughness / metalness.
	struct FPreset { const TCHAR* Key; const TCHAR* Parent; float Rough; float Metal; };
	const FPreset PRESETS[] = {
		{TEXT("wood"), TEXT("MI_LC_wood"), 0.55f, 0.f}, {TEXT("grain"), TEXT("MI_LC_grain"), 0.5f, 0.f},
		{TEXT("plaster"), TEXT("MI_LC_plaster"), 0.9f, 0.f}, {TEXT("facade"), TEXT("MI_LC_facade"), 0.9f, 0.f},
		{TEXT("paving"), TEXT("MI_LC_paving"), 0.85f, 0.f}, {TEXT("asphalt"), TEXT("MI_LC_asphalt"), 0.8f, 0.f},
		{TEXT("brick"), TEXT("MI_LC_brick"), 0.85f, 0.f}, {TEXT("bark"), TEXT("MI_LC_bark"), 0.9f, 0.f},
		{TEXT("fabric"), TEXT("MI_LC_fabric"), 0.95f, 0.f}, {TEXT("rug"), TEXT("MI_LC_fabric"), 0.95f, 0.f},
		{TEXT("plaid"), TEXT("MI_LC_fabric"), 0.95f, 0.f},
		{TEXT("white"), TEXT("MI_LC_plain"), 0.45f, 0.f}, {TEXT("paint"), TEXT("MI_LC_plain"), 0.32f, 0.f},
		{TEXT("metal"), TEXT("MI_LC_plain"), 0.32f, 1.f}, {TEXT("leaf"), TEXT("MI_LC_plain"), 0.7f, 0.f},
		{TEXT("record"), TEXT("MI_LC_plain"), 0.18f, 0.f}, {TEXT("window"), TEXT("MI_LC_plain"), 0.08f, 0.f},
		{TEXT("glass"), TEXT("MI_LC_glass"), 0.04f, 0.f}};
}

ALCWorld::ALCWorld()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	RootComponent->SetMobility(EComponentMobility::Static);
}

ALCWorld* ALCWorld::Find(const UObject* WorldContext)
{
	UWorld* World = WorldContext ? WorldContext->GetWorld() : nullptr;
	if (!World) return nullptr;
	for (TActorIterator<ALCWorld> It(World); It; ++It) return *It;
	return nullptr;
}

void ALCWorld::OnConstruction(const FTransform& Transform)
{
	Super::OnConstruction(Transform);
	if (GetWorld() && !GetWorld()->IsGameWorld() && bBuildInEditor) Build();
}

void ALCWorld::BeginPlay()
{
	Super::BeginPlay();
	Build();
}

template <typename T> T* ALCWorld::NewComp(const TCHAR* Name)
{
	T* C = NewObject<T>(this, Name ? FName(Name) : NAME_None, RF_Transient);
	C->SetupAttachment(RootComponent);
	Built.Add(C);
	return C;
}

void ALCWorld::Clear()
{
	for (USceneComponent* C : Built) if (C) C->DestroyComponent();
	Built.Reset();
	Lamps.Reset();
	HomeLamps.Reset();
	Markers.Reset();
	People.Reset();
	EmissiveWindows.Reset();
	GoalBoxes.Reset();
	PersonState.Reset();
	PhoneProp = nullptr;
	Sun = nullptr;
	SkyLight = nullptr;
	Fog = nullptr;
}

double ALCWorld::Rnd()
{
	// Same LCG as the web build's rnd(), so random details land in the same places.
	Seed = Seed * 1664525u + 1013904223u;
	return (Seed >> 8) / 16777216.0;
}

void ALCWorld::Build()
{
	Clear();
	// Tuning hooks for headless checks: -LastCutPeopleFix=pitch,yaw,roll -LastCutSignUp=1|-1 -LastCutModelYaw=deg -LastCutPeopleYaw=deg
	{
		FString V;
		if (FParse::Value(FCommandLine::Get(), TEXT("LastCutPeopleFix="), V, false))
		{
			TArray<FString> P;
			V.ParseIntoArray(P, TEXT(","));
			if (P.Num() == 3) PeopleFix = FRotator(FCString::Atof(*P[0]), FCString::Atof(*P[1]), FCString::Atof(*P[2]));
		}
		FParse::Value(FCommandLine::Get(), TEXT("LastCutSignUp="), SignUpSign);
		FParse::Value(FCommandLine::Get(), TEXT("LastCutPeopleLift="), PeopleLift);
		FParse::Value(FCommandLine::Get(), TEXT("LastCutModelYaw="), ModelYawOffset);
		FParse::Value(FCommandLine::Get(), TEXT("LastCutPeopleYaw="), PeopleYawOffset);
		FParse::Value(FCommandLine::Get(), TEXT("LastCutTree="), TreeMeshPath);
		FParse::Value(FCommandLine::Get(), TEXT("LastCutTreeScale="), TreeScale);
		FParse::Bool(FCommandLine::Get(), TEXT("LastCutWheelFlip="), bWheelFlip);
		FParse::Bool(FCommandLine::Get(), TEXT("LastCutOldSedan="), bOldSedan);
		FParse::Value(FCommandLine::Get(), TEXT("LastCutSedanYaw="), SedanYaw);
		FParse::Value(FCommandLine::Get(), TEXT("LastCutSedanMesh="), SedanMeshPath);
	}
	auto Shape = [](const TCHAR* Name)
	{
		UStaticMesh* M = LoadAsset<UStaticMesh>(FString::Printf(TEXT("%s/Shapes/%s.%s"), Root, Name, Name));
		return M ? M : LoadAsset<UStaticMesh>(FString::Printf(TEXT("/Engine/BasicShapes/%s.%s"), Name, Name));
	};
	Cube = Shape(TEXT("Cube"));
	Cylinder = Shape(TEXT("Cylinder"));
	Sphere = Shape(TEXT("Sphere"));
	Cone = Shape(TEXT("Cone"));
	if (!Cube || !Cylinder || !Sphere) return;

	BuildLighting();
	Seed = 12345;
	Place = EPlace::Home;
	BuildHome();
	BuildBackdrop();
	Seed = 777;
	Place = EPlace::Street;
	BuildStreet();
	BuildFurniture();
	BuildPeople();
	for (EPlace P : {EPlace::Home, EPlace::Street})
	{
		for (const FGoal& G : Goals(P)) Goal(P, G.Id);
		Blockers(P);
	}
	for (USceneComponent* C : Built) if (C && !C->IsRegistered()) C->RegisterComponent();
	bBuilt = true;
	ApplyTime();
	const TMap<FString, int32> Kinds = MarkerKinds;
	for (const auto& K : Kinds) SetMarker(K.Key, K.Value);
}

// ---------------------------------------------------------------- primitives

UMaterialInterface* ALCWorld::Mat(const FString& Key, const FString& Color, float Emissive)
{
	const FString CacheKey = Key + TEXT("|") + Color + TEXT("|") + FString::SanitizeFloat(Emissive);
	if (TObjectPtr<UMaterialInstanceDynamic>* Found = MatCache.Find(CacheKey)) return *Found;

	const FPreset* Preset = nullptr;
	for (const FPreset& P : PRESETS) if (Key == P.Key) Preset = &P;
	if (!Preset) Preset = &PRESETS[11];
	UMaterialInterface* Parent = LoadAsset<UMaterialInterface>(FString::Printf(TEXT("%s/Materials/%s.%s"), Root, Preset->Parent, Preset->Parent));
	const bool bFallback = !Parent;
	if (bFallback) Parent = LoadAsset<UMaterialInterface>(TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	UMaterialInstanceDynamic* MID = UMaterialInstanceDynamic::Create(Parent, this);
	const FLinearColor Tint = Hex(Color);
	if (bFallback)
	{
		MID->SetVectorParameterValue(TEXT("Color"), Tint);
	}
	else
	{
		MID->SetVectorParameterValue(TEXT("Tint"), Tint);
		MID->SetScalarParameterValue(TEXT("Roughness"), Preset->Rough);
		MID->SetScalarParameterValue(TEXT("Metallic"), Preset->Metal);
		MID->SetScalarParameterValue(TEXT("Emissive"), Emissive);
	}
	MatCache.Add(CacheKey, MID);
	return MID;
}

UStaticMeshComponent* ALCWorld::Mesh(UStaticMesh* M, const FVector& Center, const FVector& Scale, const FRotator& Rot, UMaterialInterface* Material, bool bCollide)
{
	UStaticMeshComponent* C = NewComp<UStaticMeshComponent>();
	C->SetMobility(EComponentMobility::Static);
	C->SetStaticMesh(M);
	C->SetWorldLocationAndRotation(Center, Rot);
	C->SetWorldScale3D(Scale);
	if (Material) C->SetMaterial(0, Material);
	C->SetCollisionProfileName(bCollide ? UCollisionProfile::BlockAll_ProfileName : UCollisionProfile::NoCollision_ProfileName);
	C->SetGenerateOverlapEvents(false);
	return C;
}

UStaticMeshComponent* ALCWorld::Box(double X0, double Y0, double Z0, double X1, double Y1, double Z1, const FString& Key, const FString& Color, float Emissive, bool bCollide)
{
	const double DX = FMath::Abs(X1 - X0), DY = FMath::Abs(Y1 - Y0), DZ = FMath::Abs(Z1 - Z0);
	const FVector Center = ToUE(Place, (X0 + X1) / 2, (Y0 + Y1) / 2, (Z0 + Z1) / 2);
	const bool bSolid = bCollide && (FMath::Max(DX, DZ) >= 1.0 || (DY > 0.25 && FMath::Max(DX, DZ) > 0.4));
	return Mesh(Cube, Center, FVector(FMath::Max(DZ, 0.002), FMath::Max(DX, 0.002), FMath::Max(DY, 0.002)), FRotator::ZeroRotator, Mat(Key, Color, Emissive), bSolid);
}

UStaticMeshComponent* ALCWorld::Cyl(double Cx, double Y0, double Cz, double R0, double R1, double H, const FString& Key, const FString& Color, float Emissive)
{
	const bool bCone = Cone && R1 < R0 * 0.3;
	const double R = bCone ? R0 : (R0 + R1) / 2;
	return Mesh(bCone ? Cone.Get() : Cylinder.Get(), ToUE(Place, Cx, Y0 + H / 2, Cz), FVector(2 * R, 2 * R, FMath::Max(H, 0.002)), FRotator::ZeroRotator, Mat(Key, Color, Emissive), false);
}

UStaticMeshComponent* ALCWorld::Sph(double Cx, double Cy, double Cz, double Rx, double Ry, double Rz, const FString& Key, const FString& Color, float Emissive)
{
	return Mesh(Sphere, ToUE(Place, Cx, Cy, Cz), FVector(2 * Rz, 2 * Rx, 2 * Ry), FRotator::ZeroRotator, Mat(Key, Color, Emissive), false);
}

UStaticMeshComponent* ALCWorld::Tube(const FVector& A, const FVector& B, double R, const FString& Key, const FString& Color)
{
	const FVector UA = ToUE(Place, A.X, A.Y, A.Z), UB = ToUE(Place, B.X, B.Y, B.Z);
	const FVector D = UB - UA;
	const double Len = D.Size() / 100.0;
	return Mesh(Cylinder, (UA + UB) / 2, FVector(2 * R, 2 * R, FMath::Max(Len, 0.002)), FRotationMatrix::MakeFromZ(D.GetSafeNormal()).Rotator(), Mat(Key, Color), false);
}

UStaticMeshComponent* ALCWorld::Panel(double Cx, double Y0, double Cz, double W, double H, const TCHAR* Face, const FString& Key, const FString& Color, float Emissive, double Depth)
{
	const FString F = Face;
	if (F.EndsWith(TEXT("z"))) return Box(Cx - W / 2, Y0, Cz - Depth / 2, Cx + W / 2, Y0 + H, Cz + Depth / 2, Key, Color, Emissive, false);
	return Box(Cx - Depth / 2, Y0, Cz - W / 2, Cx + Depth / 2, Y0 + H, Cz + W / 2, Key, Color, Emissive, false);
}

UStaticMeshComponent* ALCWorld::TexturedPanel(double Cx, double Y0, double Cz, double W, double H, const TCHAR* Face, const FString& Texture, float Emissive)
{
	// A plane facing the given direction, showing a texture made by Scripts/make_signs.ps1.
	UStaticMesh* Plane = LoadAsset<UStaticMesh>(FString::Printf(TEXT("%s/Shapes/Plane.Plane"), Root));
	if (!Plane) Plane = LoadAsset<UStaticMesh>(TEXT("/Engine/BasicShapes/Plane.Plane"));
	UTexture2D* Tex = LoadAsset<UTexture2D>(FString::Printf(TEXT("%s/Signs/%s.%s"), Root, *Texture, *Texture));
	UMaterialInterface* Parent = LoadAsset<UMaterialInterface>(FString::Printf(TEXT("%s/Materials/MI_LC_sign.MI_LC_sign"), Root));
	if (!Plane || !Tex || !Parent) return Panel(Cx, Y0, Cz, W, H, Face, TEXT("paint"), TEXT("#f2ede2"));
	UMaterialInstanceDynamic* MID = UMaterialInstanceDynamic::Create(Parent, this);
	MID->SetTextureParameterValue(TEXT("BaseTex"), Tex);
	MID->SetScalarParameterValue(TEXT("Emissive"), Emissive);
	// Face direction in web axes, then in Unreal.
	const FString F = Face;
	FVector2D N = F == TEXT("+z") ? FVector2D(0, 1) : F == TEXT("-z") ? FVector2D(0, -1) : F == TEXT("+x") ? FVector2D(1, 0) : FVector2D(-1, 0);
	const FVector Normal = (ToUE(Place, N.X, 0, N.Y) - ToUE(Place, 0, 0, 0)).GetSafeNormal();
	// The engine plane lies in XY facing +Z; turn +Z to the normal and keep the texture upright.
	const FRotator Rot = FRotationMatrix::MakeFromZY(Normal, FVector(0, 0, SignUpSign)).Rotator();
	const FVector Center = ToUE(Place, Cx + N.X * 0.012, Y0 + H / 2, Cz + N.Y * 0.012);
	return Mesh(Plane, Center, FVector(W, H, 1), Rot, MID, false);
}

void ALCWorld::HoleWall(double X0, double X1, double Y0, double Y1, double Z0, double Z1, double HX0, double HX1, double HY0, double HY1, const FString& Key, const FString& Color)
{
	Box(X0, Y0, Z0, HX0, Y1, Z1, Key, Color);
	Box(HX1, Y0, Z0, X1, Y1, Z1, Key, Color);
	Box(HX0, Y0, Z0, HX1, HY0, Z1, Key, Color);
	Box(HX0, HY1, Z0, HX1, Y1, Z1, Key, Color);
}

void ALCWorld::WindowUnit(double X0, double X1, double Y0, double Y1, double Z, bool bFacingNegZ)
{
	const FString Frame = TEXT("#f3f1ec");
	const double D = 0.09, Z0 = bFacingNegZ ? Z - D : Z, Z1 = bFacingNegZ ? Z + 0.02 : Z + D;
	Box(X0 - 0.06, Y0 - 0.06, Z0, X1 + 0.06, Y0, Z1, TEXT("paint"), Frame, 0, false);
	Box(X0 - 0.06, Y1, Z0, X1 + 0.06, Y1 + 0.06, Z1, TEXT("paint"), Frame, 0, false);
	Box(X0 - 0.06, Y0, Z0, X0, Y1, Z1, TEXT("paint"), Frame, 0, false);
	Box(X1, Y0, Z0, X1 + 0.06, Y1, Z1, TEXT("paint"), Frame, 0, false);
	const double Mid = (X0 + X1) / 2;
	Box(Mid - 0.03, Y0, Z0, Mid + 0.03, Y1, Z1, TEXT("paint"), Frame, 0, false);
	Box(X0, Y0 + (Y1 - Y0) * 0.62 - 0.03, Z0, X1, Y0 + (Y1 - Y0) * 0.62 + 0.03, Z1, TEXT("paint"), Frame, 0, false);
	Box(X0, Y0, (Z0 + Z1) / 2 - 0.004, X1, Y1, (Z0 + Z1) / 2 + 0.004, TEXT("glass"), TEXT("#dfe9ee"), 0, false);
	// Sill.
	Box(X0 - 0.12, Y0 - 0.1, bFacingNegZ ? Z - 0.22 : Z, X1 + 0.12, Y0 - 0.06, bFacingNegZ ? Z : Z + 0.22, TEXT("paint"), Frame, 0, false);
}

void ALCWorld::Curtain(double X0, double X1, double Y0, double Y1, double Z, const FString& Color, int32 Folds)
{
	const double W = (X1 - X0) / Folds;
	for (int32 i = 0; i < Folds; ++i)
	{
		const double Cx = X0 + W * (i + 0.5), Off = (i % 2) ? 0.035 : 0.0;
		Cyl(Cx, Y0, Z + Off, W * 0.62, W * 0.62, Y1 - Y0, TEXT("fabric"), Color);
	}
}

void ALCWorld::Plant(double X, double Y, double Z, double S, const FString& Pot)
{
	if (UStaticMesh* Real = LoadAsset<UStaticMesh>(FString::Printf(TEXT("%s/Furniture/SM_potted_plant_02.SM_potted_plant_02"), Root)))
	{
		// Poly Haven potted plant (already in the web build's assets) instead of the sphere bush.
		Mesh(Real, ToUE(Place, X, Y, Z), FVector(PlantScale * S), FRotator(0, Rnd() * 360.0, 0), nullptr, false);
		return;
	}
	Cyl(X, Y, Z, 0.14 * S, 0.11 * S, 0.3 * S, TEXT("paint"), Pot);
	const TArray<FString> Greens = {TEXT("#5f8f4e"), TEXT("#4f7d45"), TEXT("#6d9a55"), TEXT("#3f6b3a")};
	for (int32 i = 0; i < 9; ++i)
	{
		const double A = i * 2.39, D = 0.12 * S * FMath::Sqrt(i / 9.0 + 0.1), R = (0.1 + Rnd() * 0.06) * S;
		Sph(X + FMath::Cos(A) * D, Y + (0.38 + Rnd() * 0.25) * S, Z + FMath::Sin(A) * D, R, R * 0.8, R, TEXT("leaf"), Pick(Greens));
	}
}

UPointLightComponent* ALCWorld::Light(double X, double Y, double Z, const FLinearColor& Color, float Intensity, float Radius, bool bHome, bool bShadows)
{
	UPointLightComponent* L = NewComp<UPointLightComponent>();
	L->SetMobility(EComponentMobility::Movable);
	L->SetWorldLocation(ToUE(Place, X, Y, Z));
	L->SetLightColor(Color);
	L->SetIntensityUnits(ELightUnits::Candelas);
	L->SetIntensity(Intensity);
	L->SetAttenuationRadius(Radius * 100.f);
	L->SetSourceRadius(4.f);
	L->SetCastShadows(bShadows);
	L->SetUseTemperature(false);
	(bHome ? HomeLamps : Lamps).Add(L);
	return L;
}

void ALCWorld::Goal(EPlace P, const FString& Id)
{
	const FGoal* G = FindGoal(P, Id);
	if (!G) return;
	const FVector A = ToUE(P, G->Hit[0], G->Hit[1], G->Hit[2]), B = ToUE(P, G->Hit[3], G->Hit[4], G->Hit[5]);
	GoalBoxes.Add({P, Id, FBox(A.ComponentMin(B), A.ComponentMax(B))});
}

void ALCWorld::Blockers(EPlace P)
{
	// Invisible walls matching the walkable area of the web build (furniture, residents and the street edges).
	const EPlace Saved = Place;
	Place = P;
	for (const FBox2D& B : LC::Blockers(P))
	{
		UBoxComponent* C = NewComp<UBoxComponent>();
		const FVector A = ToUE(P, B.Min.X, 0, B.Min.Y), D = ToUE(P, B.Max.X, 1.8, B.Max.Y);
		C->SetWorldLocation((A + D) / 2);
		C->SetBoxExtent((D - A).GetAbs() / 2 + FVector(5, 5, 0));
		C->SetCollisionProfileName(UCollisionProfile::BlockAll_ProfileName);
		C->SetCollisionResponseToChannel(ECC_Visibility, ECR_Ignore);
		C->SetCollisionResponseToChannel(ECC_Camera, ECR_Ignore);
		C->SetHiddenInGame(true);
	}
	const FBox2D L = Limits(P);
	const double T = 0.3, M = 0.12;
	const FBox2D Walls[] = {
		FBox2D(FVector2D(L.Min.X - M - T, L.Min.Y - M - T), FVector2D(L.Max.X + M + T, L.Min.Y - M)),
		FBox2D(FVector2D(L.Min.X - M - T, L.Max.Y + M), FVector2D(L.Max.X + M + T, L.Max.Y + M + T)),
		FBox2D(FVector2D(L.Min.X - M - T, L.Min.Y - M), FVector2D(L.Min.X - M, L.Max.Y + M)),
		FBox2D(FVector2D(L.Max.X + M, L.Min.Y - M), FVector2D(L.Max.X + M + T, L.Max.Y + M))};
	for (const FBox2D& B : Walls)
	{
		UBoxComponent* C = NewComp<UBoxComponent>();
		const FVector A = ToUE(P, B.Min.X, 0, B.Min.Y), D = ToUE(P, B.Max.X, 3.0, B.Max.Y);
		C->SetWorldLocation((A + D) / 2);
		C->SetBoxExtent((D - A).GetAbs() / 2);
		C->SetCollisionProfileName(UCollisionProfile::BlockAll_ProfileName);
		C->SetCollisionResponseToChannel(ECC_Visibility, ECR_Ignore);
		C->SetCollisionResponseToChannel(ECC_Camera, ECR_Ignore);
		C->SetHiddenInGame(true);
	}
	Place = Saved;
}

// ---------------------------------------------------------------- lighting

void ALCWorld::BuildLighting()
{
	Sun = NewComp<UDirectionalLightComponent>(TEXT("Sun"));
	Sun->SetMobility(EComponentMobility::Movable);
	Sun->SetAtmosphereSunLight(true);
	Sun->SetIntensity(9.f);
	Sun->SetUseTemperature(true);
	Sun->SetTemperature(5600.f);
	Sun->SetLightSourceAngle(0.55f);
	Sun->SetDynamicShadowCascades(4);
	Sun->bCastCloudShadows = true;
	Sun->SetCastShadows(true);

	USkyAtmosphereComponent* Atmosphere = NewComp<USkyAtmosphereComponent>(TEXT("Atmosphere"));
	Atmosphere->SetMobility(EComponentMobility::Movable);

	SkyLight = NewComp<USkyLightComponent>(TEXT("SkyLight"));
	SkyLight->SetMobility(EComponentMobility::Movable);
	SkyLight->bRealTimeCapture = true;
	SkyLight->SourceType = SLS_CapturedScene;
	SkyLight->SetIntensity(1.0f);
	SkyLight->bLowerHemisphereIsBlack = false;
	SkyLight->SetLowerHemisphereColor(FLinearColor(0.12f, 0.11f, 0.1f));

	UVolumetricCloudComponent* Clouds = NewComp<UVolumetricCloudComponent>(TEXT("Clouds"));
	if (UMaterialInterface* CloudMat = LoadAsset<UMaterialInterface>(TEXT("/Engine/EngineSky/VolumetricClouds/m_SimpleVolumetricCloud_Inst.m_SimpleVolumetricCloud_Inst")))
	{
		Clouds->SetMaterial(CloudMat);
	}
	Clouds->SetLayerBottomAltitude(2.f);
	Clouds->SetLayerHeight(5.f);

	Fog = NewComp<UExponentialHeightFogComponent>(TEXT("Fog"));
	Fog->SetMobility(EComponentMobility::Movable);
	Fog->SetFogDensity(0.012f);
	Fog->SetFogHeightFalloff(0.12f);
	Fog->SetVolumetricFog(true);
	Fog->SetVolumetricFogScatteringDistribution(0.6f);
	Fog->SetVolumetricFogExtinctionScale(0.6f);
	Fog->SetVolumetricFogDistance(3000.f);

	UPostProcessComponent* PP = NewComp<UPostProcessComponent>(TEXT("PostProcess"));
	PP->bUnbound = true;
	FPostProcessSettings& S = PP->Settings;
	S.bOverride_DynamicGlobalIlluminationMethod = true;
	S.DynamicGlobalIlluminationMethod = EDynamicGlobalIlluminationMethod::Lumen;
	S.bOverride_ReflectionMethod = true;
	S.ReflectionMethod = EReflectionMethod::Lumen;
	S.bOverride_LumenSceneLightingQuality = true;
	S.LumenSceneLightingQuality = 2.f;
	S.bOverride_LumenFinalGatherQuality = true;
	S.LumenFinalGatherQuality = 2.f;
	S.bOverride_LumenReflectionQuality = true;
	S.LumenReflectionQuality = 1.f;
	S.bOverride_LumenSceneDetail = true;
	S.LumenSceneDetail = 2.f;
	S.bOverride_AutoExposureMethod = true;
	S.AutoExposureMethod = AEM_Histogram;
	S.bOverride_AutoExposureMinBrightness = true;
	S.AutoExposureMinBrightness = -2.f;
	S.bOverride_AutoExposureMaxBrightness = true;
	S.AutoExposureMaxBrightness = 12.f;
	S.bOverride_AutoExposureBias = true;
	S.AutoExposureBias = 0.6f;
	S.bOverride_AutoExposureSpeedUp = true;
	S.AutoExposureSpeedUp = 2.5f;
	S.bOverride_AutoExposureSpeedDown = true;
	S.AutoExposureSpeedDown = 1.5f;
	S.bOverride_BloomIntensity = true;
	S.BloomIntensity = 0.35f;
	S.bOverride_VignetteIntensity = true;
	S.VignetteIntensity = 0.28f;
	S.bOverride_FilmGrainIntensity = true;
	S.FilmGrainIntensity = 0.06f;
	S.bOverride_SceneFringeIntensity = true;
	S.SceneFringeIntensity = 0.15f;
	S.bOverride_AmbientOcclusionIntensity = true;
	S.AmbientOcclusionIntensity = 0.5f;
	S.bOverride_ColorSaturation = true;
	S.ColorSaturation = FVector4(1.04, 1.04, 1.04, 1);
	S.bOverride_WhiteTemp = true;
	S.WhiteTemp = 6300.f;
}

void ALCWorld::SetTime(float T, bool bInstant)
{
	TimeTarget = FMath::Clamp(T, 0.f, 1.f);
	if (bInstant) TimeNow = TimeTarget;
	ApplyTime();
}

void ALCWorld::ApplyTime()
{
	if (!Sun) return;
	// Morning sun low in the east, high around midday, golden and low by evening.
	const double T = TimeNow;
	const double Elevation = 7.0 + 41.0 * FMath::Sin(PI * (0.16 + 0.84 * T));
	const double Azimuth = -48.0 + 96.0 * T;
	Sun->SetWorldRotation(FRotator(-Elevation, Azimuth, 0));
	Sun->SetTemperature(FMath::Lerp(5900.f, 3600.f, (float)FMath::Pow(T, 2.2)));
	Sun->SetIntensity(FMath::Lerp(9.f, 5.f, (float)FMath::Pow(T, 2.0)));
	const float Dusk = FMath::Clamp((float)(T - 0.55) / 0.45f, 0.f, 1.f);
	for (UPointLightComponent* L : Lamps) if (L) L->SetVisibility(Dusk > 0.05f);
	for (UPointLightComponent* L : Lamps) if (L) L->SetIntensity(FMath::Lerp(0.f, 60.f, Dusk));
	for (UPointLightComponent* L : HomeLamps) if (L) L->SetIntensity(FMath::Lerp(6.f, 18.f, Dusk));
	for (UStaticMeshComponent* W : EmissiveWindows)
	{
		if (UMaterialInstanceDynamic* MID = Cast<UMaterialInstanceDynamic>(W ? W->GetMaterial(0) : nullptr))
		{
			MID->SetScalarParameterValue(TEXT("Emissive"), FMath::Lerp(0.05f, 1.6f, Dusk));
		}
	}
}

// ---------------------------------------------------------------- the flat

void ALCWorld::BuildHome()
{
	const double L = HOME.L, R = HOME.R, N = HOME.N, F = HOME.F, H = HOME.H;
	const FString Wall = TEXT("#efe6d6");
	Box(L - 0.2, -0.1, N - 0.2, R + 0.2, 0, F + 0.2, TEXT("wood"), TEXT("#ffffff"));
	Box(L - 0.2, H, N - 0.2, R + 0.2, H + 0.1, F + 0.2, TEXT("plaster"), TEXT("#f6f3ec"));
	// Far and near walls have real openings, so sunlight and the view come through the windows.
	HoleWall(L - 0.15, R + 0.15, 0, H, F, F + 0.15, -4.1, -1.0, 0.95, 2.55, TEXT("plaster"), Wall);
	HoleWall(L - 0.15, R + 0.15, 0, H, N - 0.15, N, -1.45, 1.2, 0.95, 2.4, TEXT("plaster"), Wall);
	Box(L - 0.15, 0, N, L, H, F, TEXT("plaster"), TEXT("#cfd9c8"));
	Box(R, 0, N, R + 0.15, H, F, TEXT("plaster"), Wall);
	const FString Trim = TEXT("#f6f1e8");
	Box(L, 0, F - 0.02, R, 0.1, F, TEXT("grain"), Trim, 0, false); Box(L, 0, N, R, 0.1, N + 0.02, TEXT("grain"), Trim, 0, false);
	Box(L, 0, N, L + 0.02, 0.1, F, TEXT("grain"), Trim, 0, false); Box(R - 0.02, 0, N, R, 0.1, F, TEXT("grain"), Trim, 0, false);
	Box(L, H - 0.06, F - 0.03, R, H, F, TEXT("white"), Trim, 0, false); Box(L, H - 0.06, N, R, H, N + 0.03, TEXT("white"), Trim, 0, false);
	Box(L, H - 0.06, N, L + 0.03, H, F, TEXT("white"), Trim, 0, false); Box(R - 0.03, H - 0.06, N, R, H, F, TEXT("white"), Trim, 0, false);

	// Far wall: big window above the sofa, with sheer curtains.
	const double WX0 = -4.1, WX1 = -1.0, WY0 = 0.95, WY1 = 2.55;
	WindowUnit(WX0, WX1, WY0, WY1, F, true);
	Tube(FVector(WX0 - 0.55, 2.78, F - 0.13), FVector(WX1 + 0.55, 2.78, F - 0.13), 0.016, TEXT("metal"), TEXT("#c9b28a"));
	Curtain(WX0 - 0.5, WX0 + 0.12, 0.3, 2.76, F - 0.16, TEXT("#efe5d2"));
	Curtain(WX1 - 0.12, WX1 + 0.5, 0.3, 2.76, F - 0.16, TEXT("#efe5d2"));

	// Rug and the books on the coffee table; the phone rests here whenever it is put down.
	Box(-3.95, 0, 1.75, 0.45, 0.012, 4.62, TEXT("rug"), TEXT("#d9c7a9"), 0, false);
	Box(-2.2, 0.48, 3.0, -1.8, 0.52, 3.28, TEXT("white"), TEXT("#7f958b"));
	Box(-2.17, 0.52, 3.02, -1.83, 0.55, 3.26, TEXT("white"), TEXT("#d8b98f"));
	Box(-2.15, 0.55, 3.04, -1.87, 0.575, 3.24, TEXT("white"), TEXT("#b85d4c"));
	Cyl(-1.15, 0.48, 3.08, 0.07, 0.07, 0.006, TEXT("white"), TEXT("#f2ede2"));
	Cyl(-1.15, 0.486, 3.08, 0.035, 0.045, 0.075, TEXT("white"), TEXT("#f6f2ea"));
	// The phone: a dark slab on the table.
	PhoneProp = Box(-1.75, 0.48, 3.12, -1.67, 0.49, 3.28, TEXT("record"), TEXT("#15171a"), 0, false);

	// Floor lamp.
	Cyl(0.48, 0, 5.62, 0.17, 0.16, 0.03, TEXT("metal"), TEXT("#3c3a36"));
	Cyl(0.48, 0.03, 5.62, 0.016, 0.016, 1.45, TEXT("metal"), TEXT("#3c3a36"));
	Cyl(0.48, 1.42, 5.62, 0.24, 0.17, 0.36, TEXT("fabric"), TEXT("#f5e7cc"), 3.f);
	Light(0.48, 1.55, 5.62, FLinearColor(1.f, 0.78f, 0.52f), 8.f, 6.f, true);

	// Bookshelf.
	const double SX0 = 0.79, SX1 = 2.12, SZ0 = 5.98, SZ1 = 6.5, SH = 2.1;
	const FString WC = TEXT("#8b6a4e");
	Box(SX0, 0, SZ0, SX0 + 0.04, SH, SZ1, TEXT("grain"), WC); Box(SX1 - 0.04, 0, SZ0, SX1, SH, SZ1, TEXT("grain"), WC);
	Box(SX0, SH - 0.04, SZ0, SX1, SH, SZ1, TEXT("grain"), WC); Box(SX0, 0, SZ1 - 0.02, SX1, SH, SZ1, TEXT("grain"), TEXT("#7a5c43"));
	const TArray<FString> Books = {TEXT("#b85d4c"), TEXT("#7f958b"), TEXT("#d8b98f"), TEXT("#5c6f85"), TEXT("#e3b55a"), TEXT("#8c6f9b"), TEXT("#f2ede2"), TEXT("#6b8f71"), TEXT("#c98e6d"), TEXT("#3f5560")};
	for (int32 Row = 0; Row < 4; ++Row)
	{
		const double Y = 0.06 + Row * 0.52;
		Box(SX0 + 0.04, Y - 0.03, SZ0, SX1 - 0.04, Y, SZ1 - 0.02, TEXT("grain"), WC, 0, false);
		double X = SX0 + 0.06;
		while (X < SX1 - 0.1)
		{
			const double BW = 0.03 + Rnd() * 0.035, BH = 0.18 + Rnd() * 0.12, BD = 0.17 + Rnd() * 0.08;
			if (Row == 1 && X > SX0 + 0.7 && X < SX0 + 1.0) { Plant(X + 0.12, Y, SZ0 + 0.24, 0.28, TEXT("#f0ebe0")); X += 0.3; continue; }
			if (Row == 3 && X > SX0 + 0.55 && X < SX0 + 0.65) { Box(X, Y, SZ0 + 0.1, X + 0.26, Y + 0.16, SZ0 + 0.42, TEXT("white"), TEXT("#d9c7a9"), 0, false); X += 0.3; continue; }
			Box(X, Y, SZ1 - 0.02 - BD, X + BW, Y + BH, SZ1 - 0.02, TEXT("paint"), Pick(Books), 0, false);
			X += BW + 0.004;
		}
	}

	// Front door with its frame and mat.
	Box(2.68, 0, F - 0.06, 4.06, 2.52, F, TEXT("paint"), TEXT("#f3eee4"), 0, false);
	Box(2.77, 0, F - 0.1, 3.97, 2.42, F - 0.05, TEXT("grain"), TEXT("#b08a66"), 0, false);
	TexturedPanel(3.37, 1.75, F - 0.1, 0.36, 0.16, TEXT("-z"), TEXT("T_Sign_HomeDoor"));
	Sph(3.85, 1.05, F - 0.12, 0.035, 0.035, 0.04, TEXT("metal"), TEXT("#caa25a"));
	Box(2.9, 0, 5.6, 3.85, 0.018, 6.2, TEXT("fabric"), TEXT("#8a6b4f"), 0, false);

	// Left wall: art.
	Box(L + 0.01, 1.4, 2.8, L + 0.04, 2.2, 3.8, TEXT("grain"), TEXT("#6b4f3a"), 0, false);
	TexturedPanel(L + 0.04, 1.45, 3.3, 0.9, 0.7, TEXT("+x"), TEXT("T_Art_1"));
	// Right wall: cabinet, art and a red box.
	Box(4.13, 0, 2.05, 4.66, 0.72, 3.68, TEXT("grain"), TEXT("#c9a57f"));
	Box(R - 0.04, 1.35, 2.65, R - 0.01, 2.2, 3.25, TEXT("grain"), TEXT("#6b4f3a"), 0, false);
	TexturedPanel(R - 0.04, 1.4, 2.95, 0.5, 0.75, TEXT("-x"), TEXT("T_Art_2"));
	Box(4.5, 0.72, 3.15, 4.62, 0.98, 3.5, TEXT("white"), TEXT("#c8463a"), 0, false);

	// Near wall: second window and a radiator.
	WindowUnit(-1.45, 1.2, 0.95, 2.4, N, false);
	Curtain(-1.95, -1.3, 0.3, 2.62, N + 0.16, TEXT("#d9a48c"), 4);
	Curtain(1.05, 1.7, 0.3, 2.62, N + 0.16, TEXT("#d9a48c"), 4);
	Tube(FVector(-2.0, 2.64, N + 0.13), FVector(1.75, 2.64, N + 0.13), 0.014, TEXT("metal"), TEXT("#c9b28a"));
	Box(-1.2, 0.12, N + 0.02, 0.95, 0.7, N + 0.14, TEXT("metal"), TEXT("#f1efe9"), 0, false);
	for (double X = -1.15; X < 0.9; X += 0.1) Box(X, 0.14, N + 0.13, X + 0.05, 0.68, N + 0.16, TEXT("metal"), TEXT("#f4f2ec"), 0, false);

	// Bed corner.
	Box(L + 0.02, 0, -2.5, L + 0.12, 1.15, -0.8, TEXT("grain"), TEXT("#9c7656"));
	Box(-4.62, 0.1, -2.45, -2.5, 0.38, -0.85, TEXT("grain"), TEXT("#b48d68"));
	Box(-4.58, 0.36, -2.41, -2.55, 0.6, -0.89, TEXT("fabric"), TEXT("#f6f3ee"));
	Box(-3.95, 0.52, -2.46, -2.48, 0.68, -0.84, TEXT("fabric"), TEXT("#8fa7bf"));
	Box(-3.98, 0.6, -2.44, -3.75, 0.69, -0.86, TEXT("fabric"), TEXT("#f6f3ee"), 0, false);
	for (double Z : {-2.12, -1.18}) Box(-4.47, 0.62, Z - 0.32, -4.17, 0.8, Z + 0.32, TEXT("fabric"), TEXT("#fbf8f1"), 0, false);
	Box(-3.4, 0.68, -2.2, -2.9, 0.71, -1.4, TEXT("fabric"), TEXT("#b5654f"), 0, false);
	Cyl(-4.42, 0.55, -0.52, 0.06, 0.04, 0.18, TEXT("white"), TEXT("#efe9dd"));
	Sph(-4.42, 0.8, -0.52, 0.11, 0.1, 0.11, TEXT("fabric"), TEXT("#f8ead0"), 4.f);
	Light(-4.42, 0.85, -0.52, FLinearColor(1.f, 0.75f, 0.5f), 3.f, 3.5f, true, false);

	// Desk corner.
	Box(3.55, 0.72, -2.47, 4.66, 0.76, -1.22, TEXT("grain"), TEXT("#d6b48c"));
	for (double X : {3.6, 4.6}) for (double Z : {-2.42, -1.28}) Cyl(X, 0, Z, 0.022, 0.022, 0.72, TEXT("metal"), TEXT("#3c3a36"));
	Cyl(3.72, 0.76, -2.25, 0.045, 0.045, 0.1, TEXT("white"), TEXT("#c8463a"));

	// Ceiling lamp.
	Cyl(0, H - 0.05, 2.0, 0.36, 0.36, 0.05, TEXT("white"), TEXT("#f7f2e8"), 6.f);
	Light(0, H - 0.25, 2.0, FLinearColor(1.f, 0.88f, 0.74f), 10.f, 9.f, true);

	// The building around the flat: outer shell, the floors below and the roof slab.
	Box(L - 0.5, -7.0, N - 0.5, R + 0.5, -0.1, F + 0.5, TEXT("facade"), TEXT("#d8cfc2"));
	Box(L - 0.5, H + 0.1, N - 0.5, R + 0.5, H + 3.2, F + 0.5, TEXT("facade"), TEXT("#d8cfc2"));
	Box(L - 0.6, H + 3.2, N - 0.6, R + 0.6, H + 3.4, F + 0.6, TEXT("white"), TEXT("#9a9187"));
}

void ALCWorld::BuildBackdrop()
{
	// Ground and neighbouring blocks around the flat, seen from its windows.
	Box(-40, -7.2, -40, 40, -7.0, 40, TEXT("paving"), TEXT("#cfc8bb"));
	const TArray<FString> Cols = {TEXT("#d9cfc1"), TEXT("#c8d2d6"), TEXT("#e3d7c6"), TEXT("#cdd5c6"), TEXT("#d6c7c4"), TEXT("#bfc9cf")};
	struct FBlock { double X0, Z0, X1, Z1, H; };
	const FBlock Blocks[] = {
		{-30, 22, -12, 30, 24}, {-9, 24, 6, 32, 18}, {9, 21, 26, 29, 28}, {-28, -26, -10, -18, 20}, {-6, -30, 10, -22, 26}, {14, -27, 30, -19, 16},
		{24, -8, 32, 12, 22}, {-34, -10, -24, 10, 18}};
	for (const FBlock& B : Blocks)
	{
		const FString Col = Pick(Cols);
		Box(B.X0, -7.0, B.Z0, B.X1, B.H - 7.0, B.Z1, TEXT("facade"), Col);
		const bool bFacesNegZ = B.Z0 > 10, bFacesPosZ = B.Z1 < -10;
		for (double Y = -4.5; Y < B.H - 8.5; Y += 2.9)
		{
			if (bFacesNegZ || bFacesPosZ)
			{
				for (double X = B.X0 + 1.0; X < B.X1 - 1.2; X += 2.1)
				{
					const bool bLit = Rnd() < 0.4;
					UStaticMeshComponent* W = Panel(X + 0.6, Y, bFacesNegZ ? B.Z0 - 0.01 : B.Z1 + 0.01, 1.1, 1.4, TEXT("+z"), TEXT("window"), bLit ? TEXT("#ffcf8f") : TEXT("#3d4a57"), bLit ? 1.f : 0.f, 0.04);
					if (bLit) EmissiveWindows.Add(W);
				}
			}
			else
			{
				for (double Z = B.Z0 + 1.0; Z < B.Z1 - 1.2; Z += 2.1)
				{
					const bool bLit = Rnd() < 0.4;
					UStaticMeshComponent* W = Panel(B.X0 > 0 ? B.X0 - 0.01 : B.X1 + 0.01, Y, Z + 0.6, 1.1, 1.4, TEXT("+x"), TEXT("window"), bLit ? TEXT("#ffcf8f") : TEXT("#3d4a57"), bLit ? 1.f : 0.f, 0.04);
					if (bLit) EmissiveWindows.Add(W);
				}
			}
		}
	}
	// A few street trees down below.
	const double TreeSpots[][2] = {{-12, 12}, {-4, 13}, {6, 12.5}, {13, 11}, {-10, -12}, {2, -13}, {12, -11}};
	UStaticMesh* RealTree = LoadAsset<UStaticMesh>(TreeMeshPath);
	for (const auto& T : TreeSpots)
	{
		if (RealTree)
		{
			Mesh(RealTree, ToUE(Place, T[0], -7.0, T[1]), FVector(0.75 + Rnd() * 0.2), FRotator(0, Rnd() * 360.0, 0), nullptr, false);
			continue;
		}
		Tube(FVector(T[0], -7.0, T[1]), FVector(T[0] + 0.1, -3.6, T[1]), 0.18, TEXT("bark"), TEXT("#ffffff"));
		for (int32 i = 0; i < 14; ++i)
		{
			const double A = i * 2.39, D = FMath::Sqrt(i / 14.0) * 1.8, R = 0.9 + Rnd() * 0.5;
			Sph(T[0] + FMath::Cos(A) * D, -3.2 + Rnd() * 2.2, T[1] + FMath::Sin(A) * D, R, R * 0.8, R, TEXT("leaf"), Pick(TArray<FString>{TEXT("#6b9a55"), TEXT("#5a8a4c"), TEXT("#7fae63")}));
		}
	}
}

// ---------------------------------------------------------------- Wutong Lane

void ALCWorld::Tree(double X, double Z, double S)
{
	if (UStaticMesh* RealTree = LoadAsset<UStaticMesh>(TreeMeshPath))
	{
		// Epic ArchVis template tree: about 11.4 m tall at scale 1.
		Mesh(RealTree, ToUE(Place, X, 0.0, Z), FVector(TreeScale * S), FRotator(0, Rnd() * 360.0, 0), nullptr, false);
		Box(X - 0.6, -0.04, Z - 0.6, X + 0.6, 0.05, Z + 0.6, TEXT("paving"), TEXT("#bdb7ab"), 0, false);
		Box(X - 0.52, 0.05, Z - 0.52, X + 0.52, 0.055, Z + 0.52, TEXT("leaf"), TEXT("#5b4a3a"), 0, false);
		return;
	}
	Tube(FVector(X, -0.02, Z), FVector(X + 0.08 * S, 2.7 * S, Z + 0.04), 0.15 * S, TEXT("bark"), TEXT("#ffffff"));
	const FVector Crown(X + 0.08 * S, 2.6 * S, Z + 0.04);
	const double Branches[][3] = {{0.9, 1.2, 0.3}, {-0.8, 1.1, -0.2}, {0.1, 1.4, -0.8}, {-0.2, 1.3, 0.8}};
	for (const auto& B : Branches) Tube(Crown, Crown + FVector(B[0] * S, B[1] * S, B[2] * S), 0.07 * S, TEXT("bark"), TEXT("#ffffff"));
	const TArray<FString> Greens = {TEXT("#6b9a55"), TEXT("#5a8a4c"), TEXT("#7fae63"), TEXT("#4f7d45"), TEXT("#8bb86b")};
	for (int32 i = 0; i < 26; ++i)
	{
		const double A = i * 2.39, D = FMath::Sqrt(i / 26.0) * 1.55 * S, Hh = 1.0 + Rnd() * 1.5 - D * 0.35;
		const double R = (0.55 + Rnd() * 0.35) * S;
		Sph(Crown.X + FMath::Cos(A) * D, Crown.Y + Hh * S, Crown.Z + FMath::Sin(A) * D * 0.85, R, R * 0.8, R, TEXT("leaf"), Pick(Greens));
	}
	Box(X - 0.6, -0.04, Z - 0.6, X + 0.6, 0.05, Z + 0.6, TEXT("paving"), TEXT("#bdb7ab"), 0, false);
	Box(X - 0.52, 0.05, Z - 0.52, X + 0.52, 0.055, Z + 0.52, TEXT("leaf"), TEXT("#5b4a3a"), 0, false);
}

void ALCWorld::Bench(double X, double Z)
{
	const FString Wood = TEXT("#b07b52");
	for (double DX : {-0.7, 0.7})
	{
		Box(X + DX - 0.03, 0, Z - 0.22, X + DX + 0.03, 0.42, Z - 0.16, TEXT("metal"), TEXT("#3d4743"), 0, false);
		Box(X + DX - 0.03, 0, Z + 0.16, X + DX + 0.03, 0.42, Z + 0.22, TEXT("metal"), TEXT("#3d4743"), 0, false);
		Box(X + DX - 0.03, 0.4, Z - 0.26, X + DX + 0.03, 0.92, Z - 0.2, TEXT("metal"), TEXT("#3d4743"), 0, false);
	}
	for (int32 i = 0; i < 3; ++i) Box(X - 0.9, 0.42, Z - 0.24 + i * 0.16, X + 0.9, 0.46, Z - 0.1 + i * 0.16, TEXT("grain"), Wood, 0, false);
	for (int32 i = 0; i < 2; ++i) Box(X - 0.9, 0.58 + i * 0.17, Z - 0.27, X + 0.9, 0.7 + i * 0.17, Z - 0.23, TEXT("grain"), Wood, 0, false);
}

void ALCWorld::LampPost(double X, double Z)
{
	if (UStaticMesh* Post = LoadAsset<UStaticMesh>(StreetLightPath))
	{
		// Epic Building template street light: a 4.2 m pole with the lamp head on top.
		Mesh(Post, ToUE(Place, X, 0.0, Z), FVector(1.0), FRotator::ZeroRotator, nullptr, false);
		Light(X, 4.0, Z, FLinearColor(1.f, 0.82f, 0.6f), 0.f, 14.f, false);
		return;
	}
	Tube(FVector(X, 0, Z), FVector(X, 4.3, Z), 0.07, TEXT("metal"), TEXT("#3f4a45"));
	Tube(FVector(X, 4.25, Z), FVector(X, 4.45, Z + 0.7), 0.035, TEXT("metal"), TEXT("#3f4a45"));
	Box(X - 0.18, 4.32, Z + 0.55, X + 0.18, 4.48, Z + 1.0, TEXT("metal"), TEXT("#3f4a45"), 0, false);
	Box(X - 0.15, 4.30, Z + 0.58, X + 0.15, 4.32, Z + 0.97, TEXT("white"), TEXT("#fff1cf"), 8.f, false);
	Light(X, 4.2, Z + 0.78, FLinearColor(1.f, 0.82f, 0.6f), 0.f, 14.f, false);
}

void ALCWorld::Bike(double X, double Z, const FString& Color)
{
	for (double DX : {-0.52, 0.52})
	{
		// Wheels: thin discs facing along x.
		UStaticMeshComponent* W = Mesh(Cylinder, ToUE(Place, X + DX, 0.34, Z), FVector(0.64, 0.64, 0.04), FRotator::ZeroRotator, Mat(TEXT("record"), TEXT("#2a2a2a")), false);
		W->SetWorldRotation(FRotationMatrix::MakeFromZ((ToUE(Place, 0, 0, 1) - ToUE(Place, 0, 0, 0)).GetSafeNormal()).Rotator());
	}
	auto P = [&](double DX, double Y) { return FVector(X + DX, Y, Z); };
	const FVector Frame[][2] = {{P(-0.52, 0.34), P(-0.05, 0.34)}, {P(-0.05, 0.34), P(0.38, 0.72)}, {P(-0.52, 0.34), P(-0.15, 0.72)}, {P(-0.15, 0.72), P(0.38, 0.72)},
		{P(-0.05, 0.34), P(-0.18, 0.8)}, {P(0.38, 0.72), P(0.52, 0.34)}, {P(0.38, 0.72), P(0.34, 0.95)}};
	for (const auto& S : Frame) Tube(S[0], S[1], 0.018, TEXT("paint"), Color);
	Box(X - 0.27, 0.8, Z - 0.05, X - 0.09, 0.84, Z + 0.05, TEXT("white"), TEXT("#2a2a2a"), 0, false);
	Tube(FVector(X + 0.34, 0.95, Z - 0.24), FVector(X + 0.34, 0.95, Z + 0.24), 0.014, TEXT("metal"), TEXT("#3a3a3a"));
	Box(X + 0.48, 0.66, Z - 0.15, X + 0.78, 0.86, Z + 0.15, TEXT("white"), TEXT("#c7b28c"), 0, false);
}

bool ALCWorld::OldSedan(double X, double Z)
{
	// A generic late-1980s three-box sedan: upright glasshouse, chrome bumpers and trim, steel wheels with hubcaps.
	UStaticMesh* Ch = LoadAsset<UStaticMesh>(TEXT("/Game/Geometry/Meshes/1M_Cube_Chamfer.1M_Cube_Chamfer"));
	UMaterialInterface* PaintBase = LoadAsset<UMaterialInterface>(TEXT("/Game/ConceptCar/Car/Assets/MI_CarPaint.MI_CarPaint"));
	UMaterialInterface* Chrome = LoadAsset<UMaterialInterface>(TEXT("/Game/ConceptCar/Car/Assets/M_Metal.M_Metal"));
	UMaterialInterface* Rubber = LoadAsset<UMaterialInterface>(TEXT("/Game/ConceptCar/Car/Assets/M_TireRubber.M_TireRubber"));
	if (!Ch || !PaintBase || !Chrome || !Rubber || !Cylinder) return false;

	// Solid, slightly weathered paint: almost no metallic flake, soft clear coat.
	UMaterialInstanceDynamic* Paint = UMaterialInstanceDynamic::Create(PaintBase, this);
	Paint->SetVectorParameterValue(TEXT("PaintColor"), SedanColor);
	Paint->SetScalarParameterValue(TEXT("FlakeIntensity"), 0.f);
	Paint->SetScalarParameterValue(TEXT("BaseRough"), 0.4f);
	Paint->SetScalarParameterValue(TEXT("ClearCoatRoughness"), 0.25f);
	UMaterialInterface* Glass = Mat(TEXT("glass"), TEXT("#c9d6d8"));
	UMaterialInterface* Head = Mat(TEXT("white"), TEXT("#f1ecdc"), 0.25f);
	UMaterialInterface* Tail = Mat(TEXT("white"), TEXT("#7e1a15"), 0.08f);
	UMaterialInterface* Amber = Mat(TEXT("white"), TEXT("#d9862e"), 0.1f);
	UMaterialInterface* Plate = Mat(TEXT("paint"), TEXT("#1f4f9c"));
	UMaterialInterface* Seat = Mat(TEXT("fabric"), TEXT("#8a7f72"));
	UMaterialInterface* Dash = Mat(TEXT("record"), TEXT("#2b2826"));
	UMaterialInterface* Steel = Mat(TEXT("metal"), TEXT("#9a9c9e"));
	UMaterialInterface* Well = Mat(TEXT("record"), TEXT("#141414"));

	// Car frame: x forward, y to the right, z up, in centimetres; parked along the street.
	const FVector Along = (ToUE(Place, 1, 0, 0) - ToUE(Place, 0, 0, 0)).GetSafeNormal();
	const FTransform Frame(FRotator(0, Along.Rotation().Yaw + CarYawOffset, 0), ToUE(Place, X, -0.12, Z));
	auto Put = [&](UStaticMesh* M, UMaterialInterface* Material, const FVector& Center, const FVector& Size, const FRotator& Rot = FRotator::ZeroRotator)
	{
		const FTransform World = FTransform(Rot, Center, Size / 100.0) * Frame;
		return Mesh(M, World.GetLocation(), World.GetScale3D(), World.Rotator(), Material, false);
	};
	auto Block = [&](UStaticMesh* M, UMaterialInterface* Material, double X0, double X1, double Z0, double Z1, double W, double Y = 0.0)
	{
		return Put(M, Material, FVector((X0 + X1) / 2, Y, (Z0 + Z1) / 2), FVector(X1 - X0, W, Z1 - Z0));
	};
	// A thin slab from A to B in the side view (x, z), e.g. a sloped window.
	auto Slab = [&](UStaticMesh* M, UMaterialInterface* Material, const FVector2D& A, const FVector2D& B, double W, double Thick, double Y = 0.0)
	{
		const FVector2D D = B - A;
		return Put(M, Material, FVector((A.X + B.X) / 2, Y, (A.Y + B.Y) / 2), FVector(D.Size(), W, Thick), FRotator(FMath::RadiansToDegrees(FMath::Atan2(D.Y, D.X)), 0, 0));
	};
	// A disc whose axis runs along the car's y (wheels, wheel wells).
	auto Disc = [&](UMaterialInterface* Material, double CX, double CZ, double Diameter, double Width, double Y)
	{
		return Put(Cylinder, Material, FVector(CX, Y, CZ), FVector(Diameter, Diameter, Width), FRotator(0, 0, 90));
	};

	const double WheelX[] = {-127.0, 127.0};
	// Body: 4.55 m x 1.69 m, flat hood and trunk, round wheel openings.
	Block(Ch, Paint, -226, 227, 30, 84, 168);
	Block(Ch, Paint, -224, 225, 80, 86, 164);
	for (double WX : WheelX) Disc(Well, WX, 31, 70, 168.4, 0);              // dark wheel wells show as round arches
	Block(Cube, Well, -200, 200, 16, 30, 150);                           // underbody
	for (double SX : {104.0, -10.0, -124.0}) Block(Cube, Rubber, SX - 0.4, SX + 0.4, 34, 84, 168.6);  // door seams
	Block(Cube, Chrome, -222, 222, 60, 61.5, 168.8);                     // thin chrome side strip
	// Chrome bumpers with a black rubber face strip.
	for (double S : {-1.0, 1.0})
	{
		const double X0 = S > 0 ? 226 : -233, X1 = S > 0 ? 233 : -226;
		Block(Ch, Chrome, X0, X1, 36, 47, 172);
		Block(Cube, Rubber, S > 0 ? X1 - 0.5 : X0 - 0.2, S > 0 ? X1 + 0.2 : X0 + 0.5, 40, 43, 168);
	}
	// Front: chrome-slatted grille between rectangular headlamps in chrome surrounds.
	Block(Cube, Dash, 226, 228, 60, 78, 84);
	for (double ZZ : {62.0, 66.0, 70.0, 74.0}) Block(Cube, Chrome, 228, 229, ZZ, ZZ + 1.5, 84);
	Block(Cube, Chrome, 227.5, 229.3, 77.5, 79, 160);
	for (double S : {-1.0, 1.0})
	{
		Block(Cube, Chrome, 226.5, 228.6, 60, 78, 36, S * 62);
		Block(Cube, Head, 227, 229, 62, 76, 32, S * 62);
		Block(Cube, Amber, 226, 229, 62, 76, 8, S * 81);
		Block(Cube, Tail, -229, -226, 58, 78, 48, S * 56);
		Block(Cube, Amber, -229, -226, 58, 78, 9, S * 80);
		// Small chrome door mirrors on a stalk.
		Block(Cube, Chrome, 96, 100, 86, 90, 8, S * 86);
		Block(Ch, Chrome, 92, 102, 90, 100, 9, S * 90);
	}
	Block(Cube, Plate, 233, 234, 33, 46, 44);
	Block(Cube, Plate, -229.8, -228.8, 61, 75, 44);
	// Interior seen through clear glass.
	Block(Cube, Dash, -120, 92, 84, 88, 144);
	Block(Ch, Dash, 78, 100, 86, 100, 140);
	for (double S : {-1.0, 1.0})
	{
		Block(Ch, Seat, 0, 30, 86, 96, 50, S * 36);
		Slab(Ch, Seat, FVector2D(-2, 90), FVector2D(-10, 125), 48, 12, S * 36);
		Block(Ch, Seat, -10, 2, 124, 134, 26, S * 36);
	}
	Block(Ch, Seat, -100, -64, 86, 96, 130);
	Slab(Ch, Seat, FVector2D(-102, 90), FVector2D(-112, 122), 130, 12);
	// Upright glasshouse with thin pillars and chrome frames.
	const FVector2D AFoot(116, 86), ATop(80, 135), CFoot(-134, 86), CTop(-106, 135);
	Slab(Cube, Glass, AFoot, ATop, 146, 1);
	Slab(Cube, Glass, CFoot, CTop, 146, 1);
	for (double S : {-1.0, 1.0})
	{
		Block(Cube, Glass, -128, 110, 86, 102, 1, S * 73.5);
		Block(Cube, Glass, -120, 99, 102, 118, 1, S * 73.5);
		Block(Cube, Glass, -112, 88, 118, 135, 1, S * 73.5);
		Slab(Ch, Paint, AFoot + FVector2D(2, 0), ATop + FVector2D(2, 0), 5, 9, S * 72.5);    // thin A pillars
		Slab(Ch, Paint, CFoot - FVector2D(9, 0), CTop - FVector2D(4, 3), 5, 12, S * 72.5);   // C pillars
		Block(Cube, Paint, -12, -6, 86, 135, 4, S * 73);                                     // B pillars
		Block(Cube, Chrome, -112, 84, 134.5, 136, 2, S * 74.5);                              // drip rail
		Slab(Cube, Chrome, AFoot + FVector2D(4, 0), ATop + FVector2D(4, 0), 1.5, 2, S * 75);
	}
	Block(Ch, Paint, -110, 84, 134, 141, 150);
	Block(Cube, Chrome, -130, 114, 85, 86.5, 150.5);
	// Steel wheels: 58 cm tyres with tall sidewalls, painted rims and domed chrome hubcaps.
	for (double WX : WheelX) for (double S : {-1.0, 1.0})
	{
		Disc(Rubber, WX, 29, 58, 17, S * 77);
		Disc(Rubber, WX, 29, 54, 18, S * 77);
		Disc(Steel, WX, 29, 36, 1, S * 86.1);
		Disc(Chrome, WX, 29, 30, 1, S * 86.7);
		Disc(Chrome, WX, 29, 12, 1.5, S * 87.3);
	}
	return true;
}

void ALCWorld::Car(double X, double Z)
{
	const double Y = -0.12;
	if (UStaticMesh* Sedan = bOldSedan ? LoadAsset<UStaticMesh>(SedanMeshPath) : nullptr)
	{
		// Mesh length runs along its Y axis: turn it so Y follows the street, and lift the centred pivot onto the road.
		const FVector Along = (ToUE(Place, 1, 0, 0) - ToUE(Place, 0, 0, 0)).GetSafeNormal();
		const double Lift = -Sedan->GetBoundingBox().Min.Z * SedanScale.Z;
		Mesh(Sedan, ToUE(Place, X, Y, Z) + FVector(0, 0, Lift), SedanScale, FRotator(0, Along.Rotation().Yaw - 90.0 + SedanYaw, 0), nullptr, false);
		return;
	}
	if (bOldSedan && OldSedan(X, Z)) return;
	if (UStaticMesh* RealCar = LoadAsset<UStaticMesh>(CarMeshPath))
	{
		// Epic ConceptCar template: length along the mesh's +X, pivot on the ground. Park it along the web x axis.
		const FVector Along = (ToUE(Place, 1, 0, 0) - ToUE(Place, 0, 0, 0)).GetSafeNormal();
		Mesh(RealCar, ToUE(Place, X, Y, Z), FVector(1.0), FRotator(0, Along.Rotation().Yaw + CarYawOffset, 0), nullptr, false);
		return;
	}
	Box(X - 2.15, Y + 0.2, Z - 0.86, X + 2.15, Y + 0.82, Z + 0.86, TEXT("paint"), TEXT("#d9dcdc"));
	Box(X - 1.25, Y + 0.76, Z - 0.78, X + 1.05, Y + 1.3, Z + 0.78, TEXT("glass"), TEXT("#2f3d48"), 0, false);
	Box(X - 1.22, Y + 1.24, Z - 0.74, X + 1.0, Y + 1.37, Z + 0.74, TEXT("paint"), TEXT("#d9dcdc"), 0, false);
	for (double WX : {-1.35, 1.35}) for (double WZ : {-0.8, 0.8})
	{
		UStaticMeshComponent* W = Mesh(Cylinder, ToUE(Place, X + WX, Y + 0.33, Z + WZ), FVector(0.66, 0.66, 0.24), FRotator::ZeroRotator, Mat(TEXT("record"), TEXT("#24262a")), false);
		W->SetWorldRotation(FRotationMatrix::MakeFromZ((ToUE(Place, 0, 0, 1) - ToUE(Place, 0, 0, 0)).GetSafeNormal()).Rotator());
	}
	for (double WZ : {-0.6, 0.6})
	{
		Box(X + 2.1, Y + 0.55, Z + WZ - 0.18, X + 2.17, Y + 0.66, Z + WZ + 0.18, TEXT("white"), TEXT("#fff4d6"), 2.f, false);
		Box(X - 2.17, Y + 0.55, Z + WZ - 0.16, X - 2.1, Y + 0.66, Z + WZ + 0.16, TEXT("white"), TEXT("#c8352d"), 1.f, false);
	}
	Box(X - 2.2, Y + 0.25, Z - 0.88, X + 2.2, Y + 0.36, Z + 0.88, TEXT("white"), TEXT("#55595d"), 0, false);
}

void ALCWorld::Cat(double X, double Y, double Z)
{
	const FString Fur = TEXT("#e39a4c");
	Sph(X, Y + 0.11, Z, 0.2, 0.1, 0.12, TEXT("fabric"), Fur);
	Sph(X + 0.2, Y + 0.14, Z + 0.02, 0.085, 0.078, 0.085, TEXT("fabric"), Fur);
	for (double SZ : {-0.045, 0.045}) Cyl(X + 0.2, Y + 0.19, Z + 0.02 + SZ, 0.03, 0.001, 0.06, TEXT("fabric"), Fur);
	FVector P(X - 0.18, Y + 0.08, Z);
	for (int32 i = 1; i <= 5; ++i)
	{
		const FVector Q(X - 0.18 - FMath::Sin(i * 0.5) * 0.12, Y + 0.06, Z + i * 0.05);
		Tube(P, Q, 0.024, TEXT("fabric"), Fur);
		P = Q;
	}
}

void ALCWorld::BuildStreet()
{
	// Ground, road and the far side of the street.
	Box(-64, -0.1, -3.95, 64, 0, 6, TEXT("paving"), TEXT("#d6cfc3"));
	Box(-64, -0.14, -4.18, 64, 0.012, -3.9, TEXT("paving"), TEXT("#d3cec4"));
	Box(-80, -0.3, -11.2, 80, -0.12, -4.1, TEXT("asphalt"), TEXT("#ffffff"));
	for (double X = -60; X < 60; X += 3.2) Box(X, -0.12, -7.72, X + 1.6, -0.115, -7.58, TEXT("paint"), TEXT("#ebe7dc"), 0, false);
	Box(-60, -0.12, -4.62, 60, -0.115, -4.52, TEXT("paint"), TEXT("#ebe7dc"), 0, false);
	Box(-80, -0.14, -11.35, 80, 0.012, -11.08, TEXT("paving"), TEXT("#d3cec4"));
	Box(-80, -0.1, -14, 80, 0, -11.2, TEXT("paving"), TEXT("#d6cfc3"));
	const TArray<FString> Cols = {TEXT("#d9cfc1"), TEXT("#c8d2d6"), TEXT("#e3d7c6"), TEXT("#cdd5c6"), TEXT("#d6c7c4"), TEXT("#bfc9cf")};
	const TArray<FString> Awnings = {TEXT("#c8463a"), TEXT("#3f6b5b"), TEXT("#d9a441"), TEXT("#3d6e9a")};
	double BX = -66;
	while (BX < 66)
	{
		const double W = 6 + Rnd() * 5, H = 7 + Rnd() * 10;
		const FString Col = Pick(Cols);
		Box(BX, 0, -20, BX + W, H, -13.6, TEXT("facade"), Col);
		Box(BX - 0.1, H, -20.1, BX + W + 0.1, H + 0.3, -13.5, TEXT("white"), TEXT("#a59d92"), 0, false);
		for (double Y = 3.1; Y < H - 1.2; Y += 2.8)
		{
			for (double X = BX + 0.7; X < BX + W - 1.3; X += 1.9)
			{
				const bool bLit = Rnd() < 0.55;
				UStaticMeshComponent* Win = Panel(X + 0.55, Y, -13.595, 1.1, 1.3, TEXT("+z"), TEXT("window"), bLit ? TEXT("#ffcf8f") : TEXT("#3d4a57"), bLit ? 1.f : 0.f, 0.03);
				if (bLit) EmissiveWindows.Add(Win);
				Box(X - 0.02, Y - 0.08, -13.6, X + 1.12, Y - 0.02, -13.45, TEXT("white"), TEXT("#efebe3"), 0, false);
			}
		}
		const FString Awn = Pick(Awnings);
		Box(BX + 0.4, 2.45, -13.6, BX + W - 0.4, 2.6, -13.0, TEXT("fabric"), Awn, 0, false);
		const double SW = FMath::Min(W - 1.2, 3.4);
		UStaticMeshComponent* Front = Panel(BX + 0.6 + SW / 2, 0.2, -13.595, SW, 2.2, TEXT("+z"), TEXT("window"), TEXT("#f6dcae"), 1.2f, 0.03);
		EmissiveWindows.Add(Front);
		Panel(BX + W - 1.1, 0, -13.595, 0.9, 2.2, TEXT("+z"), TEXT("grain"), TEXT("#6b5440"), 0, 0.05);
		BX += W + 0.25;
	}
	UStaticMesh* FarTree = LoadAsset<UStaticMesh>(TreeMeshPath);
	for (double X = -55; X < 55; X += 7.5)
	{
		if (FarTree)
		{
			Mesh(FarTree, ToUE(Place, X, 0.0, -12.2), FVector(TreeScale * (0.85 + Rnd() * 0.3)), FRotator(0, Rnd() * 360.0, 0), nullptr, false);
			continue;
		}
		Tube(FVector(X, 0, -12.2), FVector(X, 2.6, -12.2), 0.13, TEXT("bark"), TEXT("#ffffff"));
		for (int32 i = 0; i < 9; ++i)
		{
			Sph(X + (i - 4) * 0.36 + (Rnd() - 0.5) * 0.4, 3.4 + Rnd() * 1.4, -12.2 + (Rnd() - 0.5) * 1.2, 0.85, 0.72, 0.85, TEXT("leaf"),
				Pick(TArray<FString>{TEXT("#6b9a55"), TEXT("#5a8a4c"), TEXT("#7fae63")}));
		}
	}
	for (int32 SX : {-1, 1})
	{
		const double X0 = SX > 0 ? 62 : -74, X1 = X0 + 12;
		Box(X0, 0, -26, X1, 16, 14, TEXT("facade"), SX > 0 ? TEXT("#cdc4b6") : TEXT("#c5ccc8"));
	}

	// Our side: the residential block, our building entrance and the corner shop.
	struct FSection { double X0, X1; FString Col, Key; };
	TArray<FSection> Sections = {{-62, -46, TEXT("#d2c8bb"), TEXT("facade")}, {-46, -30, TEXT("#c9d0cc"), TEXT("facade")}, {-30, -10.6, TEXT("#d9cbb6"), TEXT("facade")},
		{-10.6, -7.05, TEXT("#d5d9cf"), TEXT("facade")}, {11.4, 30, TEXT("#e3dccb"), TEXT("facade")}, {30, 45, TEXT("#d8cfc4"), TEXT("facade")}, {45, 62, TEXT("#cfd5d0"), TEXT("facade")},
		{7.85, 11.4, TEXT("#ffffff"), TEXT("brick")}};
	for (const FUnit& U : UNITS) Sections.Add({U.Cx - 2.45, U.Cx + 2.45, U.Wall, TEXT("facade")});
	for (const FSection& S : Sections)
	{
		Box(S.X0, 0, 4.6, S.X1, 9, 5.4, S.Key, S.Col);
		Box(S.X0 - 0.03, 8.75, 4.45, S.X1 + 0.03, 9.05, 5.4, TEXT("white"), TEXT("#a8a097"), 0, false);
		Box(S.X0 - 0.02, 0, 4.52, S.X1 + 0.02, 0.35, 4.62, TEXT("paving"), TEXT("#bdb7ab"), 0, false);
		for (double Y : {3.3, 6.1})
		{
			for (double X = S.X0 + 0.9; X + 1.3 < S.X1 - 0.3; X += 2.4)
			{
				const bool bLit = Rnd() < 0.6;
				UStaticMeshComponent* Win = Panel(X + 0.62, Y, 4.594, 1.25, 1.35, TEXT("-z"), TEXT("window"), bLit ? TEXT("#ffd59a") : TEXT("#3d4a57"), bLit ? 1.f : 0.f, 0.03);
				if (bLit) EmissiveWindows.Add(Win);
				Box(X - 0.05, Y - 0.12, 4.42, X + 1.3, Y - 0.03, 4.6, TEXT("white"), TEXT("#f1ede5"), 0, false);
				Box(X - 0.05, Y + 1.35, 4.5, X + 1.3, Y + 1.43, 4.6, TEXT("white"), TEXT("#f1ede5"), 0, false);
			}
		}
		Box(S.X1 - 0.06, 0, 4.5, S.X1 + 0.06, 9, 4.62, TEXT("white"), TEXT("#ece7dd"), 0, false);
	}
	// Balconies and air conditioners.
	const double Balconies[][3] = {{-5.6, 3.3, 0}, {1.6, 6.1, 1}, {4.3, 3.3, 1}, {-8.8, 6.1, 0}};
	for (const auto& B : Balconies)
	{
		const double X = B[0], Y = B[1];
		Box(X - 0.2, Y - 0.2, 3.95, X + 1.5, Y - 0.08, 4.6, TEXT("white"), TEXT("#e9e4da"), 0, false);
		for (int32 K = 0; K <= 14; ++K) Tube(FVector(X - 0.15 + K * 0.12, Y - 0.08, 3.99), FVector(X - 0.15 + K * 0.12, Y + 0.85, 3.99), 0.012, TEXT("metal"), TEXT("#5b6460"));
		Tube(FVector(X - 0.2, Y + 0.85, 3.99), FVector(X + 1.5, Y + 0.85, 3.99), 0.025, TEXT("metal"), TEXT("#5b6460"));
		Plant(X + 1.2, Y - 0.08, 4.2, 0.5, TEXT("#c7785a"));
		if (B[2] > 0)
		{
			Tube(FVector(X - 0.15, Y + 1.25, 4.15), FVector(X + 1.45, Y + 1.25, 4.15), 0.006, TEXT("metal"), TEXT("#dddddd"));
			double LX = X;
			for (const TCHAR* Col : {TEXT("#f2f0ea"), TEXT("#e7b8a8"), TEXT("#a9c4d8"), TEXT("#f3d58c")})
			{
				const double W = 0.22 + Rnd() * 0.12;
				Box(LX, Y + 0.88 - Rnd() * 0.08, 4.14, LX + W, Y + 1.24, 4.16, TEXT("fabric"), Col, 0, false);
				LX += W + 0.1;
			}
		}
	}
	const double ACs[][2] = {{-2.8, 3.6}, {2.95, 6.4}, {7.2, 3.6}, {-7.7, 3.6}, {-1.6, 6.4}};
	for (const auto& A : ACs)
	{
		Box(A[0], A[1], 4.22, A[0] + 0.75, A[1] + 0.5, 4.58, TEXT("white"), TEXT("#ecebe6"), 0, false);
		Cyl(A[0] + 0.37, A[1] + 0.08, 4.21, 0.17, 0.17, 0.34, TEXT("metal"), TEXT("#8e9496"));
	}
	// Neighbour doorways.
	for (const FUnit& U : UNITS)
	{
		const double Cx = U.Cx;
		Box(Cx - 0.68, 0, 4.25, Cx + 0.68, 0.1, 4.62, TEXT("paving"), TEXT("#cfc9bd"), 0, false);
		Box(Cx - 0.66, 0, 4.5, Cx + 0.66, 2.44, 4.6, TEXT("paint"), TEXT("#f3efe7"), 0, false);
		Box(Cx - 0.525, 0.1, 4.46, Cx + 0.525, 2.35, 4.5, TEXT("paint"), U.Door, 0, false);
		TexturedPanel(Cx, 1.7, 4.455, 0.34, 0.2, TEXT("-z"), FString::Printf(TEXT("T_Sign_%s"), U.Room));
		Sph(Cx + 0.38, 1.1, 4.44, 0.03, 0.03, 0.035, TEXT("metal"), TEXT("#caa25a"));
		Box(Cx - 0.9, 2.42, 3.98, Cx + 0.9, 2.6, 4.6, TEXT("fabric"), Pick(Awnings), 0, false);
		for (double WX : {Cx - 1.65, Cx + 1.6})
		{
			UStaticMeshComponent* Win = Panel(WX, 0.95, 4.594, 0.9, 1.05, TEXT("-z"), TEXT("window"), TEXT("#ffd59a"), 1.f, 0.03);
			EmissiveWindows.Add(Win);
			Box(WX - 0.52, 0.86, 4.4, WX + 0.52, 0.95, 4.6, TEXT("white"), TEXT("#f1ede5"), 0, false);
		}
		Box(Cx + 1.12, 0.7, 4.3, Cx + 2.08, 0.86, 4.52, TEXT("grain"), TEXT("#a9744f"), 0, false);
		for (int32 K = 0; K < 6; ++K) Sph(Cx + 1.2 + K * 0.15, 0.92, 4.4, 0.08, 0.07, 0.07, TEXT("leaf"), K % 2 ? TEXT("#e86a5a") : TEXT("#f2c14e"));
		Cyl(Cx - 0.85, 2.05, 4.55, 0.06, 0.06, 0.14, TEXT("metal"), TEXT("#3d4743"));
		Sph(Cx - 0.85, 1.98, 4.52, 0.07, 0.07, 0.07, TEXT("white"), TEXT("#fff2d2"), 6.f);
		Light(Cx - 0.85, 1.9, 4.3, FLinearColor(1.f, 0.8f, 0.55f), 0.f, 5.f, false, false);
		Plant(Cx - 1.3, 0, 4.2, 0.85, TEXT("#b86f52"));
	}
	// Our entrance.
	Box(-9.25, 0, 4.2, -7.45, 0.1, 4.62, TEXT("paving"), TEXT("#cfc9bd"), 0, false);
	Box(-8.94, 0.1, 4.54, -7.74, 2.5, 4.59, TEXT("paint"), TEXT("#46524c"), 0, false);
	Box(-9.3, 2.55, 3.9, -7.38, 2.67, 4.6, TEXT("white"), TEXT("#e4e0d8"), 0, false);
	TexturedPanel(-8.34, 2.75, 4.58, 1.2, 0.6, TEXT("-z"), TEXT("T_Sign_Building"), 0.4f);
	Box(-10.3, 0.9, 4.4, -9.5, 1.65, 4.6, TEXT("paint"), TEXT("#3f6b5b"), 0, false);
	for (int32 K = 0; K < 3; ++K) Box(-10.25, 0.97 + K * 0.22, 4.38, -9.55, 1.12 + K * 0.22, 4.4, TEXT("paint"), TEXT("#4c7a69"), 0, false);
	// Corner shop.
	Box(8.0, 0, 4.5, 11.3, 0.3, 4.62, TEXT("paving"), TEXT("#bdb7ab"), 0, false);
	Panel(8.55, 0.3, 4.585, 0.9, 2.1, TEXT("-z"), TEXT("window"), TEXT("#f8e7c4"), 1.5f, 0.03);
	UStaticMeshComponent* Shop = Panel(10.15, 0.3, 4.585, 1.95, 2.1, TEXT("-z"), TEXT("window"), TEXT("#fbe9c8"), 2.f, 0.03);
	EmissiveWindows.Add(Shop);
	for (const auto& AB : {FVector2D(8.0, 8.08), FVector2D(9.0, 9.14), FVector2D(11.12, 11.2)}) Box(AB.X, 0.3, 4.48, AB.Y, 2.45, 4.6, TEXT("paint"), TEXT("#2f6b4f"), 0, false);
	Box(8.0, 2.38, 4.48, 11.2, 2.46, 4.6, TEXT("paint"), TEXT("#2f6b4f"), 0, false);
	Box(7.95, 2.5, 4.42, 11.25, 3.3, 4.6, TEXT("paint"), TEXT("#2f6b4f"), 0, false);
	TexturedPanel(9.6, 2.53, 4.415, 3.2, 0.74, TEXT("-z"), TEXT("T_Sign_Shop"), 0.6f);
	Box(7.95, 2.12, 3.82, 11.25, 2.48, 4.6, TEXT("fabric"), TEXT("#c8463a"), 0, false);
	Light(9.6, 2.0, 3.9, FLinearColor(1.f, 0.85f, 0.65f), 0.f, 6.f, false, false);
	Box(9.95, 0, 3.72, 11.05, 0.62, 4.45, TEXT("grain"), TEXT("#b07b52"));
	for (int32 i = 0; i < 3; ++i)
	{
		const double X = 10.05 + i * 0.34;
		Box(X, 0.62, 3.8, X + 0.3, 0.74, 4.35, TEXT("grain"), TEXT("#c99a63"), 0, false);
		const FString Col = i == 0 ? TEXT("#e8452f") : i == 1 ? TEXT("#f2a73b") : TEXT("#8bbf4f");
		for (int32 K = 0; K < 6; ++K) Sph(X + 0.08 + (K % 2) * 0.14, 0.78, 3.88 + (K / 2) * 0.16, 0.065, 0.06, 0.065, TEXT("white"), Col);
	}

	// Sidewalk furniture.
	const double Trees[][2] = {{-6.4, 1}, {-1.8, 1.05}, {4.0, 0.95}, {8.6, 1.08}};
	for (const auto& T : Trees) Tree(T[0], -3.3, T[1]);
	Bench(-4.1, -3.25);
	Bench(2.75, -3.25);
	Cat(2.4, 0.46, -3.2);
	LampPost(-9.0, -3.5);
	LampPost(6.3, -3.5);
	// Community notice board.
	for (double X : {0.22, 1.98}) Tube(FVector(X, 0, -3.25), FVector(X, 2.25, -3.25), 0.045, TEXT("metal"), TEXT("#3f5b4f"));
	Box(0.18, 0.92, -3.34, 2.02, 2.12, -3.18, TEXT("paint"), TEXT("#3f5b4f"));
	TexturedPanel(1.1, 0.97, -3.175, 1.74, 1.1, TEXT("+z"), TEXT("T_Sign_Board"), 0.15f);
	Box(0.02, 2.16, -3.55, 2.18, 2.26, -2.92, TEXT("paint"), TEXT("#3f5b4f"), 0, false);
	{
		UStaticMeshComponent* Mk = Mesh(Cube, ToUE(Place, 1.1, 2.15, -3.25), FVector(0.14), FRotator(45, 0, 45), Mat(TEXT("white"), TEXT("#e5483a"), 25.f), false);
		Mk->SetMobility(EComponentMobility::Movable);
		Mk->SetCastShadow(false);
		Mk->SetVisibility(false);
		Markers.Add(TEXT("board"), Mk);
	}
	Bike(-2.1, 4.2, TEXT("#c8463a"));
	Bike(3.05, 4.15, TEXT("#3d7ea6"));
	Car(-0.3, -5.9);
}

// ---------------------------------------------------------------- models

FQuat ALCWorld::PersonRotation(double WebYaw) const
{
	// Yaw in the world, applied after the fixed correction in the mesh's own frame.
	return FRotator(0, YawToUE(EPlace::Street, WebYaw) + PeopleYawOffset, 0).Quaternion() * PeopleFix.Quaternion();
}

void ALCWorld::BuildFurniture()
{
	struct FItem { const TCHAR* File; double X, Y, Z, Yaw, Scale; };
	const FItem Items[] = {
		{TEXT("Sofa_01"), -2.5, 0, 5.92, PI, 1.25}, {TEXT("throw_pillows_01"), -2.5, 0.5, 5.95, PI, 1.05},
		{TEXT("modern_arm_chair_01"), -0.72, 0, 5.55, -2.75, 1}, {TEXT("modern_coffee_table_01"), -1.65, 0, 3.25, PI / 2, 1.23},
		{TEXT("potted_plant_04"), -0.98, 0.48, 3.48, 0.6, 1}, {TEXT("modern_wooden_cabinet"), -4.45, 0, 3.38, PI / 2, 0.8},
		{TEXT("ceramic_vase_01"), -4.42, 0.54, 4.05, 0, 0.9}, {TEXT("potted_plant_01"), -4.1, 0, 0.6, 0.4, 0.92},
		{TEXT("potted_plant_02"), 2.42, 0, 6.05, 2.2, 1.05}, {TEXT("potted_plant_04"), 4.42, 0.72, 2.6, -0.8, 1.1},
		{TEXT("side_table_01"), -4.42, 0, -0.52, PI / 2, 0.95}, {TEXT("wall_clock"), 2.6, 2.15, -2.55, 0, 1.2},
		{TEXT("classic_laptop"), 4.15, 0.76, -1.8, -PI / 2, 0.5}, {TEXT("dining_chair_02"), 3.15, 0, -1.8, PI / 2, 1}};
	const EPlace Saved = Place;
	Place = EPlace::Home;
	for (const FItem& It : Items)
	{
		UStaticMesh* M = LoadAsset<UStaticMesh>(FString::Printf(TEXT("%s/Furniture/SM_%s.SM_%s"), Root, It.File, It.File));
		if (!M) continue;
		UStaticMeshComponent* C = Mesh(M, ToUE(Place, It.X, It.Y, It.Z), FVector(It.Scale), FRotator(0, YawToUE(Place, It.Yaw) + ModelYawOffset, 0), nullptr, false);
		C->SetCollisionProfileName(UCollisionProfile::BlockAllDynamic_ProfileName);
		C->SetCollisionResponseToChannel(ECC_Pawn, ECR_Ignore);
	}
	Place = Saved;
}

void ALCWorld::BuildPeople()
{
	// Realistic residents (Microsoft Rocketbox, MIT): who, where they stand, and the door goal they belong to.
	struct FWho { const TCHAR* Mesh; const TCHAR* Anim; double X, Z; const TCHAR* Goal; };
	const FWho Who[] = {
		{TEXT("SK_f14"), TEXT("A_f_idle"), -3.85, 3.95, TEXT("neighbor1")},
		{TEXT("SK_m10"), TEXT("A_m_idle"), 1.15, 3.95, TEXT("neighbor2")},
		{TEXT("SK_m14"), TEXT("A_m_idle"), 6.15, 3.95, TEXT("neighbor3")},
		{TEXT("SK_m07"), TEXT("A_m_idle"), 8.5, 3.9, TEXT("shop")}};
	Place = EPlace::Street;
	for (int32 i = 0; i < UE_ARRAY_COUNT(Who); ++i)
	{
		const FWho& W = Who[i];
		const FVector Base = ToUE(Place, W.X, 0, W.Z);
		// Marker above the head: a small glowing diamond, gold or red.
		UStaticMeshComponent* Mk = Mesh(Cube, Base + FVector(0, 0, 215), FVector(0.14, 0.14, 0.14), FRotator(45, 0, 45), Mat(TEXT("white"), TEXT("#f2c14e"), 25.f), false);
		Mk->SetMobility(EComponentMobility::Movable);
		Mk->SetCastShadow(false);
		Mk->SetVisibility(false);
		Markers.Add(W.Goal, Mk);

		USkeletalMesh* SK = LoadAsset<USkeletalMesh>(FString::Printf(TEXT("%s/People/%s.%s"), Root, W.Mesh, W.Mesh));
		if (!SK) continue;
		USkeletalMeshComponent* C = NewComp<USkeletalMeshComponent>();
		C->SetMobility(EComponentMobility::Movable);
		C->SetSkeletalMesh(SK);
		C->SetWorldLocation(Base + FVector(0, 0, PeopleLift));
		const double BaseYaw = PI;  // facing the street (-z)
		C->SetWorldRotation(PersonRotation(BaseYaw));
		C->SetCollisionProfileName(UCollisionProfile::NoCollision_ProfileName);
		C->bCastDynamicShadow = true;
		if (UAnimSequence* Anim = LoadAsset<UAnimSequence>(FString::Printf(TEXT("%s/People/%s.%s"), Root, W.Anim, W.Anim)))
		{
			C->SetAnimationMode(EAnimationMode::AnimationSingleNode);
			C->AnimationData.AnimToPlay = Anim;
			C->AnimationData.bSavedLooping = true;
			C->AnimationData.bSavedPlaying = true;
			C->AnimationData.SavedPosition = i * 0.7f;
		}
		People.Add(C);
		PersonState.Add({People.Num() - 1, FVector2D(W.X, W.Z), BaseYaw, BaseYaw, i * 1.3, W.Goal});
	}
}

// ---------------------------------------------------------------- runtime

void ALCWorld::SetMarker(const FString& GoalId, int32 Kind)
{
	MarkerKinds.Add(GoalId, Kind);
	if (TObjectPtr<UStaticMeshComponent>* M = Markers.Find(GoalId))
	{
		(*M)->SetVisibility(Kind > 0);
		if (Kind > 0) (*M)->SetMaterial(0, Mat(TEXT("white"), Kind == 2 ? TEXT("#e5483a") : TEXT("#f2c14e"), 25.f));
	}
}

void ALCWorld::SetPhoneVisible(bool bVisible)
{
	if (PhoneProp) PhoneProp->SetVisibility(bVisible);
}

FString ALCWorld::PickGoal(EPlace P, const FVector& Start, const FVector& Dir, double MaxDist) const
{
	double Best = MaxDist;
	FString Choice;
	for (const FGoalBox& G : GoalBoxes)
	{
		if (G.Place != P) continue;
		FVector HitLocation, HitNormal;
		float HitTime;
		if (FMath::LineExtentBoxIntersection(G.Box, Start, Start + Dir * MaxDist, FVector::ZeroVector, HitLocation, HitNormal, HitTime) || G.Box.IsInside(Start))
		{
			const double D = HitTime * MaxDist;
			if (D < Best) { Best = D; Choice = G.Id; }
		}
	}
	return Choice;
}

void ALCWorld::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!bBuilt) return;
	Clock += DeltaSeconds;
	const float Before = TimeNow;
	TimeNow += FMath::Clamp(TimeTarget - TimeNow, -DeltaSeconds * 0.25f, DeltaSeconds * 0.25f);
	if (!FMath::IsNearlyEqual(Before, TimeNow)) ApplyTime();

	// Residents turn their heads (and bodies) toward the player when close, like the web build.
	APawn* Player = GetWorld()->GetFirstPlayerController() ? GetWorld()->GetFirstPlayerController()->GetPawn() : nullptr;
	FVector2D PlayerPos(1e9, 1e9);
	if (Player) PlayerPos = FromUE(EPlace::Street, Player->GetActorLocation());
	for (FPerson& P : PersonState)
	{
		USkeletalMeshComponent* C = People.IsValidIndex(P.Index) ? People[P.Index] : nullptr;
		if (!C) continue;
		const double Dist = FVector2D::Distance(PlayerPos, P.Pos);
		const double Want = Dist < 4.5 ? FMath::Atan2(PlayerPos.X - P.Pos.X, PlayerPos.Y - P.Pos.Y) : P.Base;
		const double Lim = FMath::Clamp(FMath::UnwindRadians(Want - P.Base), -1.2, 1.2);
		P.Yaw = FMath::UnwindRadians(P.Yaw + FMath::Clamp(FMath::UnwindRadians(P.Base + Lim - P.Yaw), -DeltaSeconds * 2.5, DeltaSeconds * 2.5));
		C->SetWorldRotation(PersonRotation(P.Yaw));
	}
	for (auto& Pair : Markers)
	{
		if (!Pair.Value || !Pair.Value->IsVisible()) continue;
		const FVector Loc = Pair.Value->GetComponentLocation();
		const double BaseZ = Pair.Key == TEXT("board") ? 250.0 : 215.0;
		Pair.Value->SetWorldRotation(FRotator(45, Clock * 90.0, 45));
		Pair.Value->SetWorldLocation(FVector(Loc.X, Loc.Y, BaseZ + FMath::Sin(Clock * 2.4 + Loc.Y * 0.01) * 6.0));
	}
}
