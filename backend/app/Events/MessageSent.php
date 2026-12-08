<?php

namespace App\Events;

use App\Models\Message;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class MessageSent implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public Message $message
    ) {}

    /**
     * Canal privé propre à la mission.
     */
    public function broadcastOn(): PrivateChannel
    {
        return new PrivateChannel('mission.'.$this->message->mission_id);
    }

    /**
     * Nom de l'événement côté client.
     */
    public function broadcastAs(): string
    {
        return 'message.sent';
    }

    /**
     * Données diffusées : jamais de donnée sensible.
     */
    public function broadcastWith(): array
    {
        return [
            'id' => $this->message->id,
            'mission_id' => $this->message->mission_id,
            'user_id' => $this->message->user_id,
            'sender_name' => $this->message->user?->name,
            'body' => $this->message->body,
            'created_at' => $this->message->created_at?->toIso8601String(),
        ];
    }
}
