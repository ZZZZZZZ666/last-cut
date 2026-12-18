#include "LastCutGameMode.h"
#include "Player/LCCharacter.h"
#include "Player/LCPlayerController.h"
#include "World/LCWorld.h"
#include "Engine/World.h"

ALastCutGameMode::ALastCutGameMode()
{
	DefaultPawnClass = ALCCharacter::StaticClass();
	PlayerControllerClass = ALCPlayerController::StaticClass();
}

void ALastCutGameMode::StartPlay()
{
	// The level normally holds an ALCWorld; spawn one if it was opened without it.
	if (!ALCWorld::Find(this)) GetWorld()->SpawnActor<ALCWorld>();
	Super::StartPlay();
}
