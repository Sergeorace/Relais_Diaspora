<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class MessagesRead implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public int $missionId,
        public int $readerId
    ) {}

    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('mission.' . $this->missionId);
    }

    public function broadcastAs(): string
    {
        return 'messages.read';
    }

    public function broadcastWith(): array
    {
        return [
            'mission_id' => $this->missionId,
            'reader_id' => $this->readerId,
            'read_at' => now()->toIso8601String(),
        ];
    }
}
