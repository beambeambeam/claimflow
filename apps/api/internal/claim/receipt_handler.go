package claim

import (
	"context"
	"net/http"
	"strings"

	"github.com/google/uuid"

	"github.com/beambeambeam/claimflow/apps/api/internal/api"
	"github.com/beambeambeam/claimflow/apps/api/internal/auth"
	"github.com/beambeambeam/claimflow/apps/api/internal/httperr"
)

// The problems of the Receipt File errors (F-11 §1.4, §1.6, §1.7).
var (
	errReceiptNotFound = &httperr.Error{Status: http.StatusNotFound, Code: api.ProblemCodeNotFound, Title: "Receipt file not found."}
	errFileTooLarge    = &httperr.Error{
		Status: http.StatusRequestEntityTooLarge, Code: api.ProblemCodeFileTooLarge, Title: "The file is too large.",
		Errors: []api.FieldError{{Field: "size", Rule: ruleReceipt, Message: "File must be 10 MB or smaller."}},
	}
	errUnsupportedType = &httperr.Error{
		Status: http.StatusUnsupportedMediaType, Code: api.ProblemCodeUnsupportedMediaType, Title: "The file type is not supported.",
		Errors: []api.FieldError{{Field: "contentType", Rule: ruleReceipt, Message: "File must be a JPEG, PNG, WebP, or PDF."}},
	}
	errContentMismatch = &httperr.Error{
		Status: http.StatusUnsupportedMediaType, Code: api.ProblemCodeUnsupportedMediaType, Title: "The file type is not supported.",
		Errors: []api.FieldError{{Field: "contentType", Rule: ruleReceipt, Message: "This file's content does not match its type."}},
	}
	errUploadIncomplete = &httperr.Error{Status: http.StatusConflict, Code: api.ProblemCodeConflict, Title: "The upload did not finish. Try again."}
	errReceiptAttached  = &httperr.Error{Status: http.StatusConflict, Code: api.ProblemCodeConflict, Title: "Remove the file from the claim and save first."}
)

// CreateReceiptFile starts an upload for the session user. The route permission receipt:create has already been
// checked, and the request validation the filename's shape. The filename is stored trimmed.
func (h Handler) CreateReceiptFile(ctx context.Context, request api.CreateReceiptFileRequestObject) (api.CreateReceiptFileResponseObject, error) {
	user, ok := auth.UserFrom(ctx)
	if !ok {
		return nil, httperr.ErrUnauthenticated
	}

	upload, err := h.service.CreateReceiptFile(ctx, Actor{ID: user.ID, Role: user.Role}, ReceiptFileInput{
		Filename: strings.TrimSpace(request.Body.Filename), ContentType: request.Body.ContentType, Size: request.Body.Size,
	})
	if err != nil {
		return nil, problem(err)
	}

	body := api.ReceiptUpload{Id: upload.ID.String(), UploadUrl: upload.URL, ExpiresAt: upload.ExpiresAt.UTC()}
	body.UploadHeaders.ContentType = upload.ContentType
	body.UploadHeaders.XGoogContentLengthRange = upload.ContentLengthRange

	return api.CreateReceiptFile201JSONResponse{Data: body}, nil
}

// CompleteReceiptFile checks the uploaded object of the session user's Receipt File and marks it READY.
func (h Handler) CompleteReceiptFile(ctx context.Context, request api.CompleteReceiptFileRequestObject) (api.CompleteReceiptFileResponseObject, error) {
	actor, id, err := receiptTarget(ctx, request.Id)
	if err != nil {
		return nil, err
	}

	file, err := h.service.CompleteReceiptFile(ctx, actor, id)
	if err != nil {
		return nil, problem(err)
	}

	return api.CompleteReceiptFile200JSONResponse{Data: receiptFileBody(&file)}, nil
}

// DeleteReceiptFile deletes an unattached Receipt File of the session user.
func (h Handler) DeleteReceiptFile(ctx context.Context, request api.DeleteReceiptFileRequestObject) (api.DeleteReceiptFileResponseObject, error) {
	actor, id, err := receiptTarget(ctx, request.Id)
	if err != nil {
		return nil, err
	}

	if err := h.service.DeleteReceiptFile(ctx, actor, id); err != nil {
		return nil, problem(err)
	}

	return api.DeleteReceiptFile204Response{}, nil
}

// GetReceiptFileContent redirects to a signed download of a Receipt File the session user may see.
func (h Handler) GetReceiptFileContent(ctx context.Context, request api.GetReceiptFileContentRequestObject) (api.GetReceiptFileContentResponseObject, error) {
	actor, id, err := receiptTarget(ctx, request.Id)
	if err != nil {
		return nil, err
	}

	url, err := h.service.ReceiptFileURL(ctx, actor, id)
	if err != nil {
		return nil, problem(err)
	}

	return api.GetReceiptFileContent302Response{Headers: api.GetReceiptFileContent302ResponseHeaders{Location: url}}, nil
}

// receiptTarget reads the session user and the Receipt File id of the path. A malformed id is a 400.
func receiptTarget(ctx context.Context, rawID string) (Actor, uuid.UUID, error) {
	user, ok := auth.UserFrom(ctx)
	if !ok {
		return Actor{}, uuid.Nil, httperr.ErrUnauthenticated
	}

	id, err := uuid.Parse(rawID)
	if err != nil {
		return Actor{}, uuid.Nil, httperr.ErrValidation
	}

	return Actor{ID: user.ID, Role: user.Role}, id, nil
}

// receiptFileBody maps a Receipt File to the contract's.
func receiptFileBody(file *ReceiptFile) api.ReceiptFile {
	return api.ReceiptFile{
		Id: file.ID.String(), Filename: file.Filename, ContentType: api.ReceiptFileContentType(file.ContentType), Size: file.Size,
	}
}
