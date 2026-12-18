#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "LCCharacter.generated.h"

class UCameraComponent;

// First-person body: a capsule at eye height 1.5 m, walking 2.5 m/s and running 4.6 m/s like the web build.
UCLASS(Blueprintable)
class LASTCUT_API ALCCharacter : public ACharacter
{
	GENERATED_BODY()
public:
	ALCCharacter();
	virtual void Tick(float DeltaSeconds) override;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "LastCut") TObjectPtr<UCameraComponent> Camera;

	void SetRunning(bool bRun);
	bool IsRunning() const { return bRun; }
	bool IsWalking() const;

	static constexpr float EyeOffset = 62.f;

private:
	bool bRun = false;
	float Step = 0.f;
};
