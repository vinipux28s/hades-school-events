package com.hades.events.services;

import com.hades.events.exceptions.AccessDeniedAppException;
import com.hades.events.exceptions.BadRequestException;
import com.hades.events.exceptions.NotFoundException;
import com.hades.events.models.AppUser;
import com.hades.events.models.SchoolEvent;
import com.hades.events.repositories.EventRepository;
import com.hades.events.repositories.FavoritesRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Favorites and personal collections (task 13). */
@Service
public class FavoritesService {
    private final FavoritesRepository favoritesRepository;
    private final AccessPolicy accessPolicy;
    private final EventRepository eventRepository;

    public FavoritesService(
            FavoritesRepository favoritesRepository,
            AccessPolicy accessPolicy,
            EventRepository eventRepository) {
        this.favoritesRepository = favoritesRepository;
        this.accessPolicy = accessPolicy;
        this.eventRepository = eventRepository;
    }

    @Transactional
    public boolean toggleFavorite(AppUser actor, UUID eventId) {
        accessPolicy.requireAuthenticated(actor);
        accessPolicy.requireLiveEvent(eventId);
        if (favoritesRepository.isFavorite(actor.getId(), eventId)) {
            favoritesRepository.removeFavorite(actor.getId(), eventId);
            return false;
        }
        return favoritesRepository.addFavorite(actor.getId(), eventId);
    }

    public List<SchoolEvent> favoritesOf(AppUser actor) {
        accessPolicy.requireAuthenticated(actor);
        return favoritesRepository.favoriteEvents(actor.getId());
    }

    public boolean isFavorite(AppUser actor, UUID eventId) {
        return actor != null && favoritesRepository.isFavorite(actor.getId(), eventId);
    }

    public List<FavoritesRepository.CollectionRow> collectionsOf(AppUser actor) {
        accessPolicy.requireAuthenticated(actor);
        return favoritesRepository.collectionsForOwner(actor.getId());
    }

    @Transactional
    public UUID createCollection(AppUser owner, String name) {
        accessPolicy.requireAuthenticated(owner);
        String cleaned = name == null ? "" : name.strip();
        if (cleaned.isEmpty()) {
            throw new BadRequestException("Collection name is required.");
        }
        if (favoritesRepository.findCollectionIdByName(owner.getId(), cleaned).isPresent()) {
            throw new BadRequestException("You already have a collection with this name.");
        }
        return favoritesRepository.createCollection(owner.getId(), cleaned);
    }

    /** A collection item cannot be added twice (unique key expressed as a clear error). */
    @Transactional
    public void addToCollection(AppUser actor, UUID collectionId, UUID eventId) {
        requireOwnedCollection(actor, collectionId);
        SchoolEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new NotFoundException("Event not found."));
        if (event.getDeletedAt() != null) {
            throw new NotFoundException("Event not found.");
        }
        if (!favoritesRepository.addToCollection(collectionId, eventId)) {
            throw new BadRequestException("This event is already in the collection.");
        }
    }

    @Transactional
    public void removeFromCollection(AppUser actor, UUID collectionId, UUID eventId) {
        requireOwnedCollection(actor, collectionId);
        favoritesRepository.removeFromCollection(collectionId, eventId);
    }

    public List<SchoolEvent> collectionEvents(AppUser actor, UUID collectionId) {
        requireOwnedCollection(actor, collectionId);
        return favoritesRepository.collectionEvents(collectionId);
    }

    public String collectionName(AppUser actor, UUID collectionId) {
        requireOwnedCollection(actor, collectionId);
        return favoritesRepository.collectionName(collectionId);
    }

    private UUID requireOwnedCollection(AppUser actor, UUID collectionId) {
        accessPolicy.requireAuthenticated(actor);
        UUID owner = favoritesRepository.collectionOwner(collectionId)
                .orElseThrow(() -> new NotFoundException("Collection not found."));
        if (!owner.equals(actor.getId())) {
            throw new AccessDeniedAppException("Collections belong to their owner only.");
        }
        return owner;
    }
}
