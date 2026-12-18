#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "LastCutGameMode.generated.h"

UCLASS()
class LASTCUT_API ALastCutGameMode : public AGameModeBase
{
	GENERATED_BODY()
public:
	ALastCutGameMode();
	virtual void StartPlay() override;
};
