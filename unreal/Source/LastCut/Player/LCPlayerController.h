#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "InputActionValue.h"
#include "World/LCLayout.h"
#include "Game/LCTypes.h"
#include "LCPlayerController.generated.h"

class UInputAction;
class UInputMappingContext;
class ULCHud;
class ALCCharacter;
class ALCWorld;

// Drives the first-person game: walking between the flat and the street, E to interact, Q for the phone,
// auto-walking to a chosen place, and the UI. The movement rules follow dist/world.js.
UCLASS()
class LASTCUT_API ALCPlayerController : public APlayerController
{
	GENERATED_BODY()
public:
	ALCPlayerController();
	virtual void BeginPlay() override;
	virtual void SetupInputComponent() override;
	virtual void PlayerTick(float DeltaTime) override;

	bool IsHome() const { return Place == LC::EPlace::Home; }
	bool IsPhone() const { return bPhone; }
	bool SetPhone(bool bValue);
	bool MoveTo(const FString& Id);
	void TogglePhone();
	void RefreshInputMode();

	float GetSensitivity() const { return Sensitivity; }
	float SetSensitivity(float Value);
	int32 GetQuality() const { return Quality; }
	void SetQuality(int32 Level);
	bool IsFullscreen() const;
	void SetFullscreen(bool bFull);
	void QuitToDesktop();
	void PlayTone(bool bSuccess);
	bool IsSoundOn() const;
	void SetSoundOn(bool bOn);

private:
	UPROPERTY() TObjectPtr<ULCHud> Hud;
	UPROPERTY() TObjectPtr<UInputMappingContext> Context;
	UPROPERTY() TObjectPtr<UInputAction> MoveAction;
	UPROPERTY() TObjectPtr<UInputAction> LookAction;
	UPROPERTY() TObjectPtr<UInputAction> RunAction;
	UPROPERTY() TObjectPtr<UInputAction> InteractAction;
	UPROPERTY() TObjectPtr<UInputAction> PhoneAction;
	UPROPERTY() TObjectPtr<UInputAction> MenuAction;
	UPROPERTY() TObjectPtr<UInputAction> GuideAction;
	UPROPERTY() TObjectPtr<UInputAction> LogAction;
	UPROPERTY() TObjectPtr<UInputAction> QuestAction;
	UPROPERTY() TArray<TObjectPtr<UInputAction>> TravelActions;

	LC::EPlace Place = LC::EPlace::Home;
	bool bPhone = true;
	bool bRunHeld = false;
	FString Nearby;
	TArray<FVector2D> Travel;
	FString AutoGoal, NextGoal;
	float Sensitivity = 1.f;
	int32 Quality = 3;
	bool bFading = false;
	FString PendingEnter;
	float FadeTimer = 0.f;
	float StuckTimer = 0.f;
	FVector2D LastPos;

	ALCCharacter* Body() const;
	ALCWorld* World() const;
	FVector2D PlayerXZ() const;
	void Teleport(LC::EPlace P, double X, double Z, double Yaw, double Pitch = 0.04);
	void StopAuto();
	void Enter(const FString& Id);
	bool Perform(const FString& Id);
	FString ComputeNearby() const;
	void UpdateWorldState();
	void OnGameChanged(const FLCView& View);
	UFUNCTION() void HandleGameChanged(const FLCView& View);
	float TimeOverride = -1.f;  // set by -LastCutTime for screenshot runs

	void OnMove(const FInputActionValue& V);
	void OnLook(const FInputActionValue& V);
	void OnRunStart(const FInputActionValue& V);
	void OnRunStop(const FInputActionValue& V);
	void OnInteract(const FInputActionValue& V);
	void OnPhone(const FInputActionValue& V);
	void OnMenu(const FInputActionValue& V);
	void OnGuide(const FInputActionValue& V);
	void OnLog(const FInputActionValue& V);
	void OnQuest(const FInputActionValue& V);
	void OnTravel(int32 Index);
	bool Blocked() const;
};
