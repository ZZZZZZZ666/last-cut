#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "LCLayout.h"
#include "LCWorld.generated.h"

class UStaticMesh;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class UStaticMeshComponent;
class USkeletalMeshComponent;
class UDirectionalLightComponent;
class USkyLightComponent;
class UPointLightComponent;
class UBoxComponent;
class UExponentialHeightFogComponent;
class UPostProcessComponent;

// Builds the flat and Wutong Lane from the layout in dist/world.js (buildHome, buildStreet), with
// Lumen lighting, a physical sky, the photo-scanned furniture and the four residents.
// The geometry is created in the editor too, so the level can be inspected and dressed further.
UCLASS(Blueprintable)
class LASTCUT_API ALCWorld : public AActor
{
	GENERATED_BODY()
public:
	ALCWorld();

	virtual void OnConstruction(const FTransform& Transform) override;
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	static ALCWorld* Find(const UObject* WorldContext);

	// 0 = morning, 1 = evening. Eased toward like World.setTime in the web build.
	void SetTime(float T, bool bInstant = false);
	// Marker colours above doors and people: 0 none, 1 gold, 2 red.
	void SetMarker(const FString& GoalId, int32 Kind);
	// The goal under the given view ray, if the player stands close enough to use it.
	FString PickGoal(LC::EPlace Place, const FVector& Start, const FVector& Dir, double MaxDist = 4000.0) const;
	void SetPhoneVisible(bool bVisible);

	UPROPERTY(EditAnywhere, Category = "LastCut") bool bBuildInEditor = true;
	// Yaw added to imported glTF furniture and people so their front faces the authored direction.
	UPROPERTY(EditAnywhere, Category = "LastCut") float ModelYawOffset = 0.f;
	// Realistic street props from the engine's own template content (Epic, usable in UE projects).
	UPROPERTY(EditAnywhere, Category = "LastCut") FString TreeMeshPath = TEXT("/Game/ArchVis/SampleScene/Tree/HillTree_02.HillTree_02");
	UPROPERTY(EditAnywhere, Category = "LastCut") FString CarMeshPath = TEXT("/Game/ConceptCar/Car/SM_AutomotiveTP_Car.SM_AutomotiveTP_Car");
	UPROPERTY(EditAnywhere, Category = "LastCut") FString StreetLightPath = TEXT("/Game/Building/Geometry/SM_StreetLight.SM_StreetLight");
	UPROPERTY(EditAnywhere, Category = "LastCut") float TreeScale = 0.62f;
	UPROPERTY(EditAnywhere, Category = "LastCut") float CarYawOffset = 0.f;
	UPROPERTY(EditAnywhere, Category = "LastCut") float PlantScale = 0.8f;
	// Generic boxy 1990s three-box sedan built from chamfered blocks (no brand, no badge).
	UPROPERTY(EditAnywhere, Category = "LastCut") bool bOldSedan = true;
	UPROPERTY(EditAnywhere, Category = "LastCut") FLinearColor SedanColor = FLinearColor(0.012f, 0.012f, 0.013f);
	UPROPERTY(EditAnywhere, Category = "LastCut") bool bWheelFlip = false;
	// Imported parked car ("1980s Boxy Sedan", CC0): unit-sized mesh, length along +-Y, pivot at its centre.
	UPROPERTY(EditAnywhere, Category = "LastCut") FString SedanMeshPath = TEXT("/Game/LastCut/Cars/SM_OldSedan.SM_OldSedan");
	UPROPERTY(EditAnywhere, Category = "LastCut") FVector SedanScale = FVector(2.1, 2.4, 2.25);
	UPROPERTY(EditAnywhere, Category = "LastCut") float SedanYaw = 0.f;
	UPROPERTY(EditAnywhere, Category = "LastCut") float PeopleYawOffset = 0.f;
	/** Turns the imported Rocketbox meshes upright (their glTF root carries the FBX axis change). */
	UPROPERTY(EditAnywhere, Category = "LastCut") FRotator PeopleFix = FRotator(0, 0, -90);
	FQuat PersonRotation(double WebYaw) const;
	/** Height the corrected meshes are raised by (cm): the pelvis offset the import drops. */
	UPROPERTY(EditAnywhere, Category = "LastCut") float PeopleLift = 89.5f;
	/** Which way the sign texture's V axis runs on the engine plane (+1 or -1). */
	UPROPERTY(EditAnywhere, Category = "LastCut") float SignUpSign = -1.f;

private:
	UPROPERTY(Transient) TArray<TObjectPtr<USceneComponent>> Built;
	UPROPERTY(Transient) TMap<FString, TObjectPtr<UMaterialInstanceDynamic>> MatCache;
	UPROPERTY(Transient) TObjectPtr<UDirectionalLightComponent> Sun;
	UPROPERTY(Transient) TObjectPtr<USkyLightComponent> SkyLight;
	UPROPERTY(Transient) TObjectPtr<UExponentialHeightFogComponent> Fog;
	UPROPERTY(Transient) TArray<TObjectPtr<UPointLightComponent>> Lamps;
	UPROPERTY(Transient) TArray<TObjectPtr<UPointLightComponent>> HomeLamps;
	UPROPERTY(Transient) TMap<FString, TObjectPtr<UStaticMeshComponent>> Markers;
	UPROPERTY(Transient) TArray<TObjectPtr<USkeletalMeshComponent>> People;
	UPROPERTY(Transient) TObjectPtr<UStaticMeshComponent> PhoneProp;
	UPROPERTY(Transient) TArray<TObjectPtr<UStaticMeshComponent>> EmissiveWindows;

	struct FGoalBox { LC::EPlace Place; FString Id; FBox Box; };
	TArray<FGoalBox> GoalBoxes;
	struct FPerson { int32 Index; FVector2D Pos; double Base; double Yaw; double Phase; FString Goal; };
	TArray<FPerson> PersonState;
	TMap<FString, int32> MarkerKinds;
	float TimeNow = 0.f, TimeTarget = 0.f, Clock = 0.f;
	uint32 Seed = 1;
	bool bBuilt = false;

	// Builder state
	LC::EPlace Place = LC::EPlace::Home;
	TObjectPtr<UStaticMesh> Cube, Cylinder, Sphere, Cone;

	void Build();
	void Clear();
	void BuildLighting();
	void BuildHome();
	void BuildStreet();
	void BuildBackdrop();
	void BuildPeople();
	void BuildFurniture();
	void ApplyTime();

	double Rnd();
	template <typename T> const T& Pick(const TArray<T>& Items) { return Items[FMath::Min(Items.Num() - 1, (int32)(Rnd() * Items.Num()))]; }

	UMaterialInterface* Mat(const FString& Key, const FString& Color, float Emissive = 0.f);
	UStaticMeshComponent* Mesh(UStaticMesh* M, const FVector& Center, const FVector& Scale, const FRotator& Rot, UMaterialInterface* Material, bool bCollide = true);
	UStaticMeshComponent* Box(double X0, double Y0, double Z0, double X1, double Y1, double Z1, const FString& Key, const FString& Color, float Emissive = 0.f, bool bCollide = true);
	UStaticMeshComponent* Cyl(double Cx, double Y0, double Cz, double R0, double R1, double H, const FString& Key, const FString& Color, float Emissive = 0.f);
	UStaticMeshComponent* Sph(double Cx, double Cy, double Cz, double Rx, double Ry, double Rz, const FString& Key, const FString& Color, float Emissive = 0.f);
	UStaticMeshComponent* Tube(const FVector& A, const FVector& B, double R, const FString& Key, const FString& Color);
	UStaticMeshComponent* Panel(double Cx, double Y0, double Cz, double W, double H, const TCHAR* Face, const FString& Key, const FString& Color, float Emissive = 0.f, double Depth = 0.02);
	UStaticMeshComponent* TexturedPanel(double Cx, double Y0, double Cz, double W, double H, const TCHAR* Face, const FString& Texture, float Emissive = 0.f);
	void HoleWall(double X0, double X1, double Y0, double Y1, double Z0, double Z1, double HX0, double HX1, double HY0, double HY1, const FString& Key, const FString& Color);
	void WindowUnit(double X0, double X1, double Y0, double Y1, double Z, bool bFacingNegZ);
	void Curtain(double X0, double X1, double Y0, double Y1, double Z, const FString& Color, int32 Folds = 5);
	void Plant(double X, double Y, double Z, double S, const FString& Pot);
	void Tree(double X, double Z, double S = 1.0);
	void Bench(double X, double Z);
	void LampPost(double X, double Z);
	void Bike(double X, double Z, const FString& Color);
	void Car(double X, double Z);
	bool OldSedan(double X, double Z);
	void Cat(double X, double Y, double Z);
	UPointLightComponent* Light(double X, double Y, double Z, const FLinearColor& Color, float Intensity, float Radius, bool bHome, bool bShadows = true);
	void Goal(LC::EPlace P, const FString& Id);
	void Blockers(LC::EPlace P);
	template <typename T> T* NewComp(const TCHAR* Name = nullptr);
};
