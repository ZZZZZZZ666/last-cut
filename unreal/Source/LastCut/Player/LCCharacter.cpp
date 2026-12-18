#include "LCCharacter.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "GameFramework/CharacterMovementComponent.h"

ALCCharacter::ALCCharacter()
{
	PrimaryActorTick.bCanEverTick = true;
	GetCapsuleComponent()->InitCapsuleSize(20.f, 88.f);
	bUseControllerRotationYaw = true;
	bUseControllerRotationPitch = false;
	bUseControllerRotationRoll = false;

	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	Camera->SetupAttachment(GetCapsuleComponent());
	Camera->SetRelativeLocation(FVector(0, 0, EyeOffset));
	Camera->bUsePawnControlRotation = true;
	Camera->SetFieldOfView(78.f);
	Camera->PostProcessSettings.bOverride_DepthOfFieldFocalDistance = false;

	UCharacterMovementComponent* Move = GetCharacterMovement();
	Move->MaxWalkSpeed = 250.f;
	Move->MaxAcceleration = 1400.f;
	Move->BrakingDecelerationWalking = 2400.f;
	Move->GroundFriction = 10.f;
	Move->MaxStepHeight = 20.f;
	Move->bOrientRotationToMovement = false;
	Move->SetWalkableFloorAngle(50.f);
}

void ALCCharacter::SetRunning(bool bInRun)
{
	bRun = bInRun;
	GetCharacterMovement()->MaxWalkSpeed = bRun ? 460.f : 250.f;
}

bool ALCCharacter::IsWalking() const
{
	return GetVelocity().Size2D() > 30.f;
}

void ALCCharacter::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	// A light head bob while walking.
	const bool bWalk = IsWalking();
	if (bWalk) Step += DeltaSeconds * (bRun ? 13.f : 9.f);
	const float Bob = bWalk ? FMath::Sin(Step) * (bRun ? 3.4f : 2.2f) : 0.f;
	const FVector Rel = Camera->GetRelativeLocation();
	Camera->SetRelativeLocation(FVector(Rel.X, Rel.Y, FMath::FInterpTo(Rel.Z, EyeOffset + Bob, DeltaSeconds, 12.f)));
}
